import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/server/db/client';
import { generateLinkToken, hashLinkToken } from '@/server/crypto/link-tokens';
import type { MemberActor } from '@/server/policies';
import { sessionActor, signIn, signUp } from '@/server/services/auth';
import { createLink, currentLink, extendLink, resolve, revokeLink } from '@/server/services/links';
import { deleteWorkspace, replaceWorkspace } from '@/server/services/purge';
import {
  changeRequestStatus,
  createRequest,
  editRequest,
  getRequest,
  listRequests,
} from '@/server/services/requests';
import { saveTemplate } from '@/server/services/templates';
import { MiB } from '@/domain/limits';

const account = () => ({
  email: `${randomUUID()}@example.com`,
  password: 'valid-test-password',
  name: 'Test owner',
  workspace: 'Test agency',
});
const owner = account();
const other = account();
const request = {
  title: 'Creative kit',
  clientName: 'Test client',
  contactName: 'Test contact',
  message: '',
  brandColor: '#abcdef',
  dueDate: '',
  slots: [
    { label: 'Logo', hint: '', kind: 'LOGO', allowedTypes: ['SVG'], maxBytes: MiB, required: true },
  ],
};
let a: MemberActor, b: MemberActor;
let aToken: string, aRequest: string, bRequest: string;
const ip = () => randomUUID();

beforeAll(async () => {
  aToken = await signUp(owner);
  const actors = await Promise.all([sessionActor(aToken), signUp(other).then(sessionActor)]);
  if (!(actors[0] && actors[1])) throw new Error('Could not establish test sessions.');
  [a, b] = actors as [MemberActor, MemberActor];
  [aRequest, bRequest] = await Promise.all([
    createRequest(a, request),
    createRequest(b, request),
  ]).then((rows) => rows.map((row) => row.id));
});

afterAll(async () => {
  try {
    const users = await db.user.findMany({
      where: { email: { in: [owner.email, other.email] } },
      select: { id: true, memberships: { select: { workspaceId: true } } },
    });
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL dropdesk.purge = 'on'`;
      await tx.workspace.deleteMany({
        where: {
          id: {
            in: users.flatMap(({ memberships }) =>
              memberships.map(({ workspaceId }) => workspaceId),
            ),
          },
        },
      });
      await tx.user.deleteMany({ where: { id: { in: users.map(({ id }) => id) } } });
    });
  } finally {
    await db.$disconnect();
  }
});

describe('agency sign-in', () => {
  it('creates an owner and workspace together and rejects duplicate email without a second workspace', async () => {
    const memberships = await db.membership.findMany({
      where: { userId: a.userId },
      include: { workspace: true },
    });
    expect(memberships).toHaveLength(1);
    expect(memberships[0]).toMatchObject({ role: 'OWNER', workspace: { name: owner.workspace } });
    await expect(
      signUp({ ...owner, email: owner.email.toUpperCase(), workspace: 'Duplicate fixture' }),
    ).rejects.toMatchObject({ code: 'DUPLICATE_EMAIL' });
    expect(await db.workspace.count({ where: { name: 'Duplicate fixture' } })).toBe(0);
    expect((await db.user.findUniqueOrThrow({ where: { id: a.userId } })).passwordHash).toMatch(
      /^\$argon2id\$/,
    );
  });

  it('allows attempts from another IP and clears throttling when the window expires', async () => {
    const address = ip();
    const now = new Date();
    for (let attempt = 0; attempt < 5; attempt++) {
      await expect(
        signIn({ ...owner, password: 'wrong-test-password' }, address, now),
      ).rejects.toMatchObject({ code: 'INVALID_LOGIN' });
    }
    await expect(signIn(owner, address, now)).rejects.toMatchObject({ code: 'THROTTLED' });
    await expect(signIn(owner, ip(), now).then(sessionActor)).resolves.toEqual(a);
    await expect(
      signIn(owner, address, new Date(now.getTime() + 15 * 60_000)).then(sessionActor),
    ).resolves.toEqual(a);
  });

  it('reloads membership for an already issued session', async () => {
    const temp = { ...account(), workspace: 'Temporary test workspace' };
    const token = await signUp(temp);
    const actor = await sessionActor(token);
    if (!actor) throw new Error('Could not establish test session.');
    await db.$transaction([
      db.workspace.delete({ where: { id: actor.workspaceId } }),
      db.user.delete({ where: { id: actor.userId } }),
    ]);
    expect(await sessionActor(token)).toBeNull();
  });

  it('replaces an owner workspace while preserving credentials and retiring its links', async () => {
    const credentials = { ...account(), workspace: 'Workspace to replace' };
    const replacement = 'Replacement workspace';
    const session = await signUp(credentials);
    const actor = await sessionActor(session);
    if (!actor) throw new Error('Could not establish test session.');
    try {
      const { id: requestId } = await createRequest(actor, request);
      const { token } = await createLink(actor, requestId, 7);
      await expect(replaceWorkspace(actor, 'Wrong name', replacement)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
      await expect(sessionActor(session)).resolves.toEqual(actor);

      const workspaceId = await replaceWorkspace(actor, credentials.workspace, replacement);
      expect(workspaceId).not.toBe(actor.workspaceId);
      const current = { ...actor, workspaceId };
      await expect(sessionActor(session)).resolves.toEqual(current);
      await expect(signIn(credentials, ip()).then(sessionActor)).resolves.toEqual(current);
      await expect(getRequest(current, requestId)).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(resolve(token, ip())).rejects.toMatchObject({ code: 'LINK_CLOSED' });
      await expect(getRequest(b, bRequest)).resolves.toMatchObject({ id: bRequest });
    } finally {
      const active = await sessionActor(session);
      if (active) await deleteWorkspace(active, active.workspaceId === actor.workspaceId ? credentials.workspace : replacement);
    }
  });
});

describe('request tenancy', () => {
  it.each([
    ['read', () => getRequest(b, aRequest)],
    ['edit', () => editRequest(b, aRequest, request)],
    ['close', () => changeRequestStatus(b, aRequest, 'CLOSED')],
    ['copy link', () => currentLink(b, aRequest)],
    ['share', () => createLink(b, aRequest, 7)],
    ['extend', () => extendLink(b, aRequest, 8)],
    ['revoke', () => revokeLink(b, aRequest)],
    ['save template', () => saveTemplate(b, aRequest, 'Cross-tenant test')],
  ] as const)('hides another workspace from %s', async (_label, run) => {
    await expect(run()).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('lists only the current tenant and rejects foreign slot IDs on edit', async () => {
    expect((await listRequests(a)).map(({ id }) => id)).toEqual([aRequest]);
    const { slots } = await getRequest(b, bRequest);
    await expect(
      editRequest(a, aRequest, { ...request, slots: [{ ...request.slots[0], id: slots[0].id }] }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await getRequest(a, aRequest)).slots).toHaveLength(1);
  });
});

describe('share capabilities', () => {
  it('recovers the owner copy without storing the raw token or granting another request', async () => {
    const { token } = await createLink(a, aRequest, 7);
    const actor = await resolve(token, ip());
    expect(actor).toMatchObject({ workspaceId: a.workspaceId, requestId: aRequest });
    expect((await currentLink(a, aRequest))?.token).toBe(token);
    const persisted = await db.shareLink.findUnique({ where: { tokenHash: hashLinkToken(token) } });
    expect(JSON.stringify(persisted)).not.toContain(token);
    await expect(getRequest(actor, bRequest)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(createRequest(actor, request)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('returns the same error for unknown, expired, rotated, revoked and closed links', async () => {
    const now = new Date();
    const old = await createLink(a, aRequest, 1, new Date(now.getTime() - 2 * 86_400_000));
    await expect(resolve(old.token, ip(), now)).rejects.toMatchObject({ code: 'LINK_CLOSED' });
    const first = await createLink(a, aRequest, 7, now);
    const second = await createLink(a, aRequest, 7, now);
    await expect(resolve(first.token, ip())).rejects.toMatchObject({ code: 'LINK_CLOSED' });
    await revokeLink(a, aRequest);
    await expect(resolve(second.token, ip())).rejects.toMatchObject({ code: 'LINK_CLOSED' });
    const third = await createLink(a, aRequest, 7);
    await changeRequestStatus(a, aRequest, 'CLOSED');
    await expect(resolve(third.token, ip())).rejects.toMatchObject({ code: 'LINK_CLOSED' });
    await changeRequestStatus(a, aRequest, 'OPEN');
    await expect(resolve(third.token, ip())).rejects.toMatchObject({ code: 'LINK_CLOSED' });
    await expect(resolve(generateLinkToken(), ip())).rejects.toMatchObject({ code: 'LINK_CLOSED' });
  });

  it('extends expiry while preserving the active token', async () => {
    const now = new Date();
    const issued = await createLink(a, aRequest, 7, now);
    const extended = await extendLink(a, aRequest, 12, now);
    const latest = await currentLink(a, aRequest);
    expect(extended.expiresAt.getTime()).toBeGreaterThan(issued.expiresAt.getTime());
    expect(latest).toEqual({ token: issued.token, expiresAt: extended.expiresAt });
  });

  it('throttles repeated failed lookups by IP', async () => {
    const address = ip();
    for (let i = 0; i < 30; i++)
      await expect(resolve('invalid', address)).rejects.toMatchObject({ code: 'LINK_CLOSED' });
    await expect(resolve('invalid', address)).rejects.toMatchObject({ code: 'THROTTLED' });
  });
});
