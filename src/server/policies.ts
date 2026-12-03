import { DomainError } from '@/domain/errors';

export type MemberActor = { kind: 'member'; userId: string; workspaceId: string; role: 'OWNER' };
export type LinkActor = { kind: 'link'; linkId: string; requestId: string; workspaceId: string };
export type Actor = MemberActor | LinkActor;
type Resource = { workspaceId: string; requestId?: string };

const rights = {
  'workspace:read': ['member'],
  'workspace:write': ['member'],
  'request:list': ['member'],
  'request:read': ['member', 'link'],
  'request:write': ['member'],
  'template:read': ['member'],
  'template:write': ['member'],
  'share:write': ['member'],
  'upload:write': ['member', 'link'],
  'review:read': ['member'],
  'review:write': ['member'],
  'file:read': ['member'],
  'preview:read': ['member', 'link'],
  'activity:read': ['member'],
} as const satisfies Record<string, readonly Actor['kind'][]>;

export function assertCan(actor: Actor, action: keyof typeof rights, resource: Resource) {
  const allowed: readonly Actor['kind'][] = rights[action];
  if (
    actor.workspaceId !== resource.workspaceId ||
    !allowed.includes(actor.kind) ||
    (actor.kind === 'link' && actor.requestId !== resource.requestId)
  ) {
    throw new DomainError('NOT_FOUND');
  }
}

export function memberOnly(actor: Actor): asserts actor is MemberActor {
  assertCan(actor, 'workspace:read', { workspaceId: actor.workspaceId });
}