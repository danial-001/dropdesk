import { createHmac } from 'node:crypto';
import type { Prisma } from '@/generated/prisma/client';
import { env } from '@/lib/env';

export function bucketKey(scope: 'login' | 'link', ...keys: string[]) {
  return createHmac('sha256', env.JWT_SECRET).update(JSON.stringify([scope, ...keys])).digest('hex');
}

export async function rateBucket(tx: Prisma.TransactionClient, key: string, now: Date, windowMs: number) {
  await tx.$executeRaw`
    INSERT INTO "RateBucket" (key, "windowStart", count)
    VALUES (${key}, ${now}, 0)
    ON CONFLICT (key) DO NOTHING
  `;
  const [row] = await tx.$queryRaw<{ windowStart: Date; count: number }[]>`
    SELECT "windowStart", count FROM "RateBucket" WHERE key = ${key} FOR UPDATE
  `;
  const active = now.getTime() - row.windowStart.getTime() < windowMs;
  return {
    count: active ? row.count : 0,
    addFailure: () => tx.rateBucket.update({
      where: { key },
      data: active ? { count: { increment: 1 } } : { windowStart: now, count: 1 },
    }),
    clear: () => tx.rateBucket.update({ where: { key }, data: { count: 0, windowStart: now } }),
  };
}