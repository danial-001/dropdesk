import { hash, verify } from '@node-rs/argon2';
import { DomainError } from '@/domain/errors';
import { loginInput, parse, signupInput } from '@/domain/validation';
import { env } from '@/lib/env';
import { db } from '@/server/db/client';
import { databaseErrorInfo } from '@/server/db/errors';
import { signSession, validateSession } from '@/server/crypto/session';
import type { MemberActor } from '@/server/policies';
import { bucketKey, rateBucket } from './rate';

// The native library defaults to Argon2id.
const hashOptions = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };
let dummyHash: Promise<string> | undefined;

export async function signUp(input: unknown) {
  const { name, workspace, email, password } = parse(signupInput, input);
  const passwordHash = await hash(password, hashOptions);
  try {
    const user = await db.user.create({
      data: {
        name, email, passwordHash,
        memberships: { create: { workspace: { create: { name: workspace } } } },
      },
      select: { id: true },
    });
    return signSession(user.id, env.JWT_SECRET);
  } catch (error) {
    if (databaseErrorInfo(error).code === '23505') throw new DomainError('DUPLICATE_EMAIL');
    throw error;
  }
}

export async function signIn(input: unknown, ip: string, now = new Date()) {
  const { email, password } = parse(loginInput, input);
  const key = bucketKey('login', email, ip);
  const result = await db.$transaction(async (tx) => {
    const bucket = await rateBucket(tx, key, now, 15 * 60_000);
    if (bucket.count >= 5) return { error: 'THROTTLED' } as const;
    const user = await tx.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } });
    const hashToCheck = user?.passwordHash ?? await (dummyHash ??= hash('DropDesk sign-in comparison', hashOptions));
    if (!await verify(hashToCheck, password) || !user) {
      await bucket.addFailure();
      return { error: 'INVALID_LOGIN' } as const;
    }
    await bucket.clear();
    return { userId: user.id } as const;
  });
  if (result.error) throw new DomainError(result.error);
  return signSession(result.userId, env.JWT_SECRET, now);
}

export async function sessionActor(token: string | undefined): Promise<MemberActor | null> {
  if (!token) return null;
  const id = await validateSession(token, env.JWT_SECRET);
  if (!id) return null;
  const membership = await db.membership.findFirst({
    where: { userId: id }, orderBy: { workspaceId: 'asc' },
    select: { workspaceId: true, userId: true, role: true },
  });
  return membership && { kind: 'member', ...membership };
}