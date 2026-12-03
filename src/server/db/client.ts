import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';
import { env } from '@/lib/env';

const globalDb = globalThis as typeof globalThis & {
  dropdeskDb?: PrismaClient;
  dropdeskClientClass?: typeof PrismaClient;
};
const cached = env.NODE_ENV === 'production' || globalDb.dropdeskClientClass === PrismaClient
  ? globalDb.dropdeskDb
  : undefined;
if (!cached && globalDb.dropdeskDb) void globalDb.dropdeskDb.$disconnect().catch(() => {});

const connection = new URL(env.DATABASE_URL);
if (env.STORAGE_DRIVER === 'blob' && connection.searchParams.get('sslmode') === 'require') {
  connection.searchParams.set('sslmode', 'verify-full');
}

export const db = cached ?? new PrismaClient({
  adapter: new PrismaPg({
    connectionString: connection.href,
    max: env.STORAGE_DRIVER === 'local' ? 12 : 5,
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: 30_000,
  }),
  transactionOptions: { maxWait: 15_000, timeout: 20_000 },
});
globalDb.dropdeskDb = db;
globalDb.dropdeskClientClass = PrismaClient;
