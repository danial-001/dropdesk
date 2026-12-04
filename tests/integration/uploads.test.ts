import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import sharp from 'sharp';
import { fromBufferPromise } from 'yauzl';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from '@/lib/env';
import { db } from '@/server/db/client';
import { dayMs, MiB } from '@/domain/limits';
import { sessionActor, signUp } from '@/server/services/auth';
import { acceptedZip, originalFile, thumbnail } from '@/server/services/files';
import { createLink, resolve, revokeLink } from '@/server/services/links';
import { deleteWorkspace, sweep } from '@/server/services/purge';
import { createRequest, getRequest, changeRequestStatus } from '@/server/services/requests';
import { getReviewHistory, reviewFile } from '@/server/services/review';
import { finalizeUpload, issueUpload, receiveLocalUpload } from '@/server/services/uploads';
import { LocalStorage } from '@/server/storage/local';
import type { FileStorage } from '@/server/storage/types';
import type { Actor, MemberActor } from '@/server/policies';

const svg = (color: string) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="${color}"/></svg>`,
  );
const data = svg('#324E90');
const email = () => `${randomUUID()}@example.com`;
let root: string, files: LocalStorage, owner: MemberActor, other: MemberActor;
let otherRequest: Awaited<ReturnType<typeof getRequest>>;
const slotInput = {
  label: '../Primary logo',
  hint: '',
  kind: 'LOGO',
  allowedTypes: ['SVG'],
  maxBytes: MiB,
  required: true,
};
const content = {
  title: 'Brand kit',
  clientName: 'Café Lumen',
  contactName: 'John',
  message: '',
  brandColor: '#115450',
  dueDate: '',
  slots: [slotInput],
};

async function agency(name: string) {
  const token = await signUp({
    name: 'Fixture owner',
    workspace: name,
    email: email(),
    password: 'test-only-password',
  });
  const result = await sessionActor(token);
  if (!result) throw new Error('Missing test actor');
  return result;
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'dropdesk-uploads-'));
  files = new LocalStorage(root);
  owner = await agency('Upload fixture');
  other = await agency('Other fixture');
  const { id } = await createRequest(other, content);
  otherRequest = await getRequest(other, id);
});

afterAll(async () => {
  try {
    for (const [actor, name] of [
      [owner, 'Upload fixture'],
      [other, 'Other fixture'],
    ] as const) {
      if (actor && (await db.workspace.count({ where: { id: actor.workspaceId } })))
        await deleteWorkspace(actor, name, files);
    }
  } finally {
    await db.$disconnect();
    if (root) await rm(root, { recursive: true, force: true });
  }
});

async function place(payload = content) {
  const { id } = await createRequest(owner, payload);
  const { token } = await createLink(owner, id, 7);
  const link = await resolve(token, randomUUID());
  return { request: await getRequest(owner, id), link, token };
}

async function staged(actor: Actor, slotId: string, bytes: Buffer, name = 'logo.svg') {
  const issued = await issueUpload(actor, { slotId, bytes: bytes.length, name });
  if (issued.driver !== 'local') throw new Error('Integration suite requires local storage');
  await receiveLocalUpload(
    actor,
    issued.id,
    issued.signature,
    new Response(Buffer.from(bytes)).body,
    files,
  );
  return issued.id;
}

async function upload(actor: Actor, slotId: string, bytes = data) {
  return finalizeUpload(actor, await staged(actor, slotId, bytes), files);
}

const accept = (slotId: string, versionId: string) => ({ action: 'accept', slotId, versionId });

describe('file lifecycle', () => {
  it('accepts only eligible slots in the capability request and makes a WebP preview', async () => {
    const { request, link } = await place();
    const [slot] = request.slots;
    await expect(
      issueUpload(link, { slotId: otherRequest.slots[0].id, bytes: data.length, name: 'logo.svg' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const version = await upload(link, slot.id);
    const file = await thumbnail(link, version.id, files);
    expect(file.headers['Content-Type']).toBe('image/webp');
    expect(
      Buffer.from(await new Response(file.stream).arrayBuffer()).toString('ascii', 8, 12),
    ).toBe('WEBP');
    const original = await originalFile(owner, version.id, files);
    expect(original.headers).toMatchObject({
      'Content-Type': 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    });
    expect(original.headers['Content-Disposition']).toMatch(/^attachment/);
    expect(await new Response(original.stream).text()).toBe(data.toString());
    await reviewFile(owner, accept(slot.id, version.id));
    await expect(
      issueUpload(link, { slotId: slot.id, bytes: data.length, name: 'logo.svg' }),
    ).rejects.toMatchObject({ code: 'SLOT_LOCKED' });
    await expect(originalFile(link, version.id, files)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    for (const read of [
      () => originalFile(other, version.id, files),
      () => thumbnail(other, version.id, files),
      () => acceptedZip(other, request.id, files),
      () => getReviewHistory(other, slot.id),
      () => reviewFile(other, accept(slot.id, version.id)),
    ]) {
      await expect(read()).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }
  });

  it('refuses finalize and thumbnails after revocation and drops quarantine', async () => {
    const { request, link } = await place();
    const [slot] = request.slots;
    const version = await upload(link, slot.id);
    const pending = await staged(link, slot.id, data);
    const key = (await db.pendingUpload.findUniqueOrThrow({ where: { id: pending } }))
      .quarantineKey;
    await revokeLink(owner, request.id);
    await expect(finalizeUpload(link, pending, files)).rejects.toMatchObject({
      code: 'LINK_CLOSED',
    });
    expect(await files.get(key)).toBeNull();
    await expect(thumbnail(link, version.id, files)).rejects.toMatchObject({ code: 'LINK_CLOSED' });
  });

  it('keeps arbitrary originals private and previews only recognized safe images', async () => {
    const { request, link } = await place({
      ...content,
      slots: [slotInput, { ...slotInput, kind: 'DOCUMENT' }],
    });
    const png = await sharp(data).png().toBuffer();
    for (const [index, payload] of [
      [0, Buffer.from('<svg><script/></svg>')],
      [1, png],
    ] as const) {
      const pending = await staged(
        link,
        request.slots[index].id,
        payload,
        index ? 'contract.pdf' : 'logo.svg',
      );
      const version = await finalizeUpload(link, pending, files);
      expect(version.detectedType).toBe(index ? 'PNG' : 'OTHER');
      const original = await originalFile(owner, version.id, files);
      expect(new Uint8Array(await new Response(original.stream).arrayBuffer())).toEqual(new Uint8Array(payload));
      expect(original.headers).toMatchObject({ 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
      expect(original.headers['Content-Disposition']).toMatch(/^attachment;/);
      if (!index) await expect(thumbnail(link, version.id, files)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }
    expect(await db.fileVersion.count({ where: { slot: { requestId: request.id } } })).toBe(2);
    expect(await db.activity.count({ where: { requestId: request.id, type: 'UPLOADED' } })).toBe(2);
    expect(await Array.fromAsync(files.list(`quarantine/${request.id}/`))).toEqual([]);
  });

  it('pins review to the displayed version and makes concurrent decisions exclusive', async () => {
    const { request, link } = await place();
    const [slot] = request.slots;
    const first = await upload(link, slot.id);
    const second = await upload(link, slot.id, svg('#1B2847'));
    await expect(reviewFile(owner, accept(slot.id, first.id))).rejects.toMatchObject({
      code: 'STALE_VERSION',
      number: 2,
    });
    expect((await getRequest(owner, request.id)).slots[0]).toMatchObject({
      currentVersionId: second.id,
      state: 'UPLOADED',
    });
    const decisions = await Promise.allSettled(
      Array.from({ length: 10 }, (_, i) =>
        reviewFile(
          owner,
          i % 2
            ? accept(slot.id, second.id)
            : {
                action: 'requestChanges',
                slotId: slot.id,
                versionId: second.id,
                note: 'Please include the alternate logo.',
              },
        ),
      ),
    );
    expect(decisions.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  });

  it('compensates if storage has written both objects and the transaction fails', async () => {
    const { request, link } = await place();
    const pending = await staged(link, request.slots[0].id, data);
    const failAfterWrite: FileStorage = {
      get: files.get.bind(files),
      list: files.list.bind(files),
      remove: files.remove.bind(files),
      put: async (key, body) => {
        await files.put(key, body);
        if (key.endsWith('.webp')) throw new Error('fixture write interruption');
      },
    };
    await expect(finalizeUpload(link, pending, failAfterWrite)).rejects.toThrow(
      'fixture write interruption',
    );
    expect(await db.fileVersion.count({ where: { id: pending } })).toBe(0);
    expect(await db.pendingUpload.count({ where: { id: pending } })).toBe(0);
    expect(await Array.fromAsync(files.list(`files/${owner.workspaceId}/${request.id}/`))).toEqual(
      [],
    );
  });

  it('preserves the agency note in review history after a replacement', async () => {
    const { request, link } = await place();
    const [slot] = request.slots;
    const first = await upload(link, slot.id);
    const note = 'Please include the monochrome version.';
    await reviewFile(owner, {
      action: 'requestChanges',
      slotId: slot.id,
      versionId: first.id,
      note,
    });
    await upload(link, slot.id);
    expect((await getRequest(link, request.id)).slots[0].changeNote).toBeNull();
    expect((await getReviewHistory(owner, slot.id)).lastNote).toBe(note);
  });

  it('checks the actual quota again at finalize', async () => {
    const { request, link } = await place({
      ...content,
      slots: Array.from({ length: 2 }, () => ({
        ...slotInput,
        kind: 'DOCUMENT',
        allowedTypes: ['PDF'],
      })),
    });
    const quota = env.WORKSPACE_QUOTA_MB;
    env.WORKSPACE_QUOTA_MB = 1;
    try {
      const pdf = Buffer.concat([
        Buffer.from('%PDF-1.7\n'),
        Buffer.alloc(600 * 1024, 32),
        Buffer.from('\n%%EOF'),
      ]);
      const first = await staged(link, request.slots[0].id, pdf, 'contract.pdf');
      const second = await staged(link, request.slots[1].id, pdf, 'contract.pdf');
      await finalizeUpload(link, first, files);
      await expect(finalizeUpload(link, second, files)).rejects.toMatchObject({
        code: 'QUOTA_EXCEEDED',
      });
    } finally {
      env.WORKSPACE_QUOTA_MB = quota;
    }
  });

  it('streams clean, unique ZIP entries for only the accepted versions', async () => {
    const { request, link } = await place({ ...content, slots: [slotInput, slotInput, slotInput] });
    for (const [index, slot] of request.slots.entries()) {
      const version = await upload(link, slot.id);
      if (index < 2) await reviewFile(owner, accept(slot.id, version.id));
    }
    const file = await acceptedZip(owner, request.id, files);
    const zip = await fromBufferPromise(
      Buffer.from(await new Response(file.stream).arrayBuffer()),
      { lazyEntries: true },
    );
    const names = [];
    for await (const entry of zip.eachEntry()) names.push(entry.fileName);
    expect(names).toEqual(['cafe-lumen/primary-logo.svg', 'cafe-lumen/primary-logo-2.svg']);
  });

  it('sweeps past retention files and stale quarantine, once per expired link', async () => {
    const { request, link } = await place();
    const oldVersion = await upload(link, request.slots[0].id);
    const otherVersion = await upload(other, otherRequest.slots[0].id);
    const stale = `quarantine/${request.id}/stale`;
    await files.put(stale, data);
    const age = new Date(Date.now() - 2 * 3_600_000);
    await utimes(join(root, stale), age, age);
    const now = new Date();
    await changeRequestStatus(
      owner,
      request.id,
      'CLOSED',
      new Date(now.getTime() - (env.RETENTION_DAYS + 1) * dayMs),
    );
    await createLink(other, otherRequest.id, 7, new Date(now.getTime() - 8 * dayMs));
    const sweepTime = new Date(now.getTime() + 8 * dayMs);
    await sweep(env.CRON_SECRET, files, sweepTime);
    await sweep(env.CRON_SECRET, files, sweepTime);
    expect(await files.get(stale)).toBeNull();
    await expect(originalFile(owner, oldVersion.id, files)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    const preserved = await originalFile(other, otherVersion.id, files);
    await preserved.stream.cancel();
    expect(
      await db.activity.count({ where: { requestId: request.id, type: 'REQUEST_CLOSED' } }),
    ).toBe(1);
    expect(
      await db.activity.count({ where: { requestId: otherRequest.id, type: 'LINK_EXPIRED' } }),
    ).toBe(1);
  });

  it('deletes every workspace row and storage object without affecting the other owner', async () => {
    await deleteWorkspace(owner, 'Upload fixture', files);
    expect(await db.workspace.count({ where: { id: owner.workspaceId } })).toBe(0);
    expect(await db.user.count({ where: { id: owner.userId } })).toBe(0);
    expect(await db.request.count({ where: { workspaceId: owner.workspaceId } })).toBe(0);
    expect(await Array.fromAsync(files.list(`files/${owner.workspaceId}/`))).toEqual([]);
    expect(await db.workspace.count({ where: { id: other.workspaceId } })).toBe(1);
    expect(await Array.fromAsync(files.list(`files/${other.workspaceId}/`))).not.toHaveLength(0);
  });
});
