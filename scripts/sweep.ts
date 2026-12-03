import 'dotenv/config';
import { env } from '@/lib/env';
import { db } from '@/server/db/client';
import { sweep } from '@/server/services/purge';

try {
  await sweep(env.CRON_SECRET);
} finally {
  await db.$disconnect();
}