import type { Prisma } from '@/generated/prisma/client';
import type { Actor } from '@/server/policies';
import { DomainError } from '@/domain/errors';

export function requestScope(actor: Actor) {
  return { workspaceId: actor.workspaceId, ...(actor.kind === 'link' ? { id: actor.requestId } : {}) };
}

export async function lockWorkspace(tx: Prisma.TransactionClient, workspaceId: string) {
  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Workspace" WHERE id = ${workspaceId}::uuid FOR UPDATE
  `;
  if (!locked.length) throw new DomainError('NOT_FOUND');
}