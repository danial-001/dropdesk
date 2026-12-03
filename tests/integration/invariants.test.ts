import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/server/db/client';
import { databaseErrorInfo, mapDatabaseError } from '@/server/db/errors';

const id = { user: randomUUID(), workspace: randomUUID(), request: randomUUID(), first: randomUUID(), second: randomUUID(), v1: randomUUID(), v2: randomUUID(), activity: randomUUID() };
const link = {
  requestId: id.request,
  createdById: id.user,
  expiresAt: new Date(Date.now() + 60_000),
};

function versionData(slotId: string, versionId: string, number = 1) {
  return {
    id: versionId, slotId, number, storageKey: `test/${versionId}`, originalName: 'logo.svg',
    cleanName: 'logo.svg', detectedType: 'SVG' as const, bytes: 64, sha256: '0'.repeat(64),
    uploadedVia: 'MEMBER' as const,
  };
}

beforeAll(async () => {
  await db.$transaction(async (tx) => {
    await tx.user.create({ data: { id: id.user, name: 'Test user', email: `${id.user}@example.com`, passwordHash: 'test-only' } });
    await tx.workspace.create({ data: { id: id.workspace, name: 'Test workspace' } });
    await tx.request.create({ data: {
      id: id.request, workspaceId: id.workspace, createdById: id.user, title: 'Test request',
      clientName: 'Test client', contactName: 'Test contact', message: '', brandColor: '#324E90',
      slots: { create: [id.first, id.second].map((slotId, position) => ({
        id: slotId, position, label: 'Logo', hint: '', kind: 'LOGO', allowedTypes: ['SVG'], maxBytes: 1024, required: true,
      })) },
    } });
    await tx.fileVersion.createMany({ data: [versionData(id.first, id.v1), versionData(id.second, id.v2)] });
    await tx.slot.update({ where: { id: id.first }, data: { state: 'UPLOADED', currentVersionId: id.v1 } });
    await tx.activity.create({ data: { id: id.activity, workspaceId: id.workspace, requestId: id.request, type: 'UPLOADED' } });
  });
});

afterAll(async () => {
  try {
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL dropdesk.purge = 'on'`;
      await tx.workspace.deleteMany({ where: { id: id.workspace } });
      await tx.user.deleteMany({ where: { id: id.user } });
    });
  } finally {
    await db.$disconnect();
  }
});

async function fails(promise: Promise<unknown>, code: string, mapped: string) {
  const result = await promise.then(() => null, (error: unknown) => error);
  expect(databaseErrorInfo(result).code).toBe(code);
  expect(mapDatabaseError(result)).toHaveProperty('code', mapped);
}

describe('PostgreSQL invariants', () => {
  it('I1 requires a current version for a non-missing slot', async () => {
    await fails(db.$executeRaw`UPDATE "Slot" SET state = 'UPLOADED' WHERE id = ${id.second}::uuid`, '23514', 'INVALID_INPUT');
  });
  it('I2 requires the accepted version and locks it to the current version', async () => {
    await fails(db.$executeRaw`UPDATE "Slot" SET state = 'ACCEPTED' WHERE id = ${id.first}::uuid`, '23514', 'INVALID_INPUT');
    const otherVersion = randomUUID();
    await db.fileVersion.create({ data: versionData(id.first, otherVersion, 2) });
    await fails(db.$executeRaw`UPDATE "Slot" SET state = 'ACCEPTED', "acceptedVersionId" = ${otherVersion}::uuid WHERE id = ${id.first}::uuid`, '23514', 'INVALID_INPUT');
  });
  it('I3 requires a change note', async () => {
    await fails(db.$executeRaw`UPDATE "Slot" SET state = 'NEEDS_CHANGES' WHERE id = ${id.first}::uuid`, '23514', 'INVALID_INPUT');
  });
  it('I4 allows one active link in concurrent transactions', async () => {
    const create = () => db.$transaction((tx) => tx.shareLink.create({ data: {
      ...link, tokenHash: randomUUID(), tokenCiphertext: 'test-only',
    } }));
    const results = await Promise.allSettled([create(), create()]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((result) => result.status === 'rejected');
    await fails(Promise.reject(rejected?.reason), '23505', 'LINK_CONFLICT');
    expect(await db.shareLink.count({ where: { requestId: id.request, revokedAt: null } })).toBe(1);
  });
  it('I5 blocks inserting into an accepted slot and editing or deleting versions', async () => {
    await db.$executeRaw`UPDATE "Slot" SET state = 'ACCEPTED', "acceptedVersionId" = "currentVersionId" WHERE id = ${id.first}::uuid`;
    await fails(db.fileVersion.create({ data: versionData(id.first, randomUUID(), 3) }), 'P0001', 'SLOT_LOCKED');
    await fails(db.$executeRaw`UPDATE "FileVersion" SET bytes = 42 WHERE id = ${id.v1}::uuid`, 'P0001', 'INVALID_INPUT');
    await fails(db.$executeRaw`DELETE FROM "FileVersion" WHERE id = ${id.v1}::uuid`, 'P0001', 'INVALID_INPUT');
  });
  it('I6 keeps activity append-only', async () => {
    await fails(db.$executeRaw`UPDATE "Activity" SET type = 'LINK_EXPIRED' WHERE id = ${id.activity}::uuid`, 'P0001', 'INVALID_INPUT');
    await fails(db.$executeRaw`DELETE FROM "Activity" WHERE id = ${id.activity}::uuid`, 'P0001', 'INVALID_INPUT');
  });
  it('I7 rejects references to versions from another slot', async () => {
    await fails(db.$executeRaw`UPDATE "Slot" SET "currentVersionId" = ${id.v2}::uuid, "acceptedVersionId" = ${id.v2}::uuid WHERE id = ${id.first}::uuid`, '23503', 'INVALID_INPUT');
  });
  it('I8 checks size, expiry and color ranges', async () => {
    await fails(db.$executeRaw`UPDATE "Slot" SET "maxBytes" = 52428801 WHERE id = ${id.first}::uuid`, '23514', 'INVALID_INPUT');
    await fails(db.$executeRaw`UPDATE "ShareLink" SET "expiresAt" = "createdAt" WHERE "requestId" = ${id.request}::uuid`, '23514', 'INVALID_INPUT');
    await fails(db.$executeRaw`UPDATE "Request" SET "brandColor" = '#bug' WHERE id = ${id.request}::uuid`, '23514', 'INVALID_INPUT');
  });
});