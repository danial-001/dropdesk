import { DomainError } from '@/domain/errors';
import { idInput, parse } from '@/domain/validation';
import { db } from '@/server/db/client';
import { assertCan, memberOnly, type Actor } from '@/server/policies';

export async function listActivity(actor: Actor, inputId?: unknown) {
  memberOnly(actor);
  const requestId = inputId === undefined ? undefined : parse(idInput, inputId);
  assertCan(actor, 'activity:read', { workspaceId: actor.workspaceId, requestId });
  const entries = await db.activity.findMany({
    where: { workspaceId: actor.workspaceId, requestId },
    orderBy: { createdAt: 'desc' },
    take: 30,
    select: {
      id: true,
      type: true,
      data: true,
      requestId: true,
      createdAt: true,
      request: { select: { title: true } },
    },
  });
  if (
    requestId &&
    !entries.length &&
    !(await db.request.findFirst({
      where: { id: requestId, workspaceId: actor.workspaceId },
      select: { id: true },
    }))
  )
    throw new DomainError('NOT_FOUND');
  return entries;
}

export async function unreadActivity(actor: Actor) {
  memberOnly(actor);
  assertCan(actor, 'activity:read', { workspaceId: actor.workspaceId });
  const read = await db.activityRead.findUnique({
    where: { userId_workspaceId: { userId: actor.userId, workspaceId: actor.workspaceId } },
    select: { lastReadAt: true },
  });
  return db.activity.count({
    where: {
      workspaceId: actor.workspaceId,
      ...(read ? { createdAt: { gt: read.lastReadAt } } : {}),
    },
  });
}

export async function markRead(actor: Actor, now = new Date()) {
  memberOnly(actor);
  assertCan(actor, 'activity:read', { workspaceId: actor.workspaceId });
  await db.$executeRaw`
    INSERT INTO "ActivityRead" ("userId", "workspaceId", "lastReadAt")
    VALUES (${actor.userId}::uuid, ${actor.workspaceId}::uuid, ${now})
    ON CONFLICT ("userId", "workspaceId") DO UPDATE
    SET "lastReadAt" = greatest("ActivityRead"."lastReadAt", excluded."lastReadAt")
  `;
}

export async function overview(actor: Actor, now = new Date()) {
  assertCan(actor, 'request:list', { workspaceId: actor.workspaceId });
  const active = { workspaceId: actor.workspaceId, status: 'OPEN' as const };
  const expiry = {
    revokedAt: null,
    expiresAt: { gt: now, lte: new Date(now.getTime() + 48 * 3_600_000) },
  };
  const [open, review, expiring, attention, activity] = await Promise.all([
    db.request.count({ where: active }),
    db.slot.count({ where: { request: active, state: 'UPLOADED' } }),
    db.shareLink.count({ where: { ...expiry, request: active } }),
    db.request.findMany({
      where: {
        ...active,
        OR: [{ slots: { some: { state: 'UPLOADED' } } }, { links: { some: expiry } }],
      },
      select: {
        id: true,
        title: true,
        clientName: true,
        dueAt: true,
        slots: { select: { state: true } },
      },
      take: 10,
      orderBy: { createdAt: 'desc' },
    }),
    listActivity(actor),
  ]);
  return { open, review, expiring, attention, activity };
}
