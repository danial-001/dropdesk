import type { Prisma } from '@/generated/prisma/client';
import { db } from '@/server/db/client';
import { log } from '@/server/log';
import type { FileStorage } from '@/server/storage/types';

export async function scheduleRemoval(tx: Prisma.TransactionClient, keys: readonly (string | null)[]) {
  const data = [...new Set(keys.flatMap((key) => key ? [key] : []))].map((key) => ({ key }));
  if (data.length) await tx.storageDelete.createMany({ data, skipDuplicates: true });
  return data.map(({ key }) => key);
}

export async function removeQueued(files: FileStorage, keys?: readonly string[]) {
  const queue = keys ?? (await db.storageDelete.findMany({ take: 250, orderBy: { createdAt: 'asc' } })).map(({ key }) => key);
  for (const key of queue) {
    try {
      await files.remove(key);
      await db.storageDelete.deleteMany({ where: { key } });
    } catch {
      log('error', 'storage.cleanup_failed');
    }
  }
}