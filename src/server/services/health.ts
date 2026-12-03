import { db } from '@/server/db/client';
import { log } from '@/server/log';

export async function checkDatabase() {
  try {
    await db.$queryRaw`SELECT 1`;
    return true;
  } catch {
    log('error', 'database.unavailable');
    return false;
  }
}