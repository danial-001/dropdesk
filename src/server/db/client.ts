import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';
import { env } from '@/lib/env';

const globalDb = globalThis as typeof globalThis & { dropdeskDb?: PrismaClient };
export const db = globalDb.dropdeskDb ?? new PrismaClient({
  adapter: new PrismaPg({
    connectionString: env.DATABASE_URL,
    max: 5,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30_000,
  }),
});
if (env.NODE_ENV !== 'production') globalDb.dropdeskDb = db;