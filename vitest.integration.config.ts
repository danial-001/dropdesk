import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const target = process.env.TEST_DATABASE_URL;
if (!target || !/\/[a-z0-9_]+_test$/.test(new URL(target).pathname)) {
  throw new Error('Point TEST_DATABASE_URL at a dedicated database ending in _test.');
}
for (const url of [process.env.DATABASE_URL, process.env.DIRECT_URL]) {
  if (url && new URL(url).host + new URL(url).pathname === new URL(target).host + new URL(target).pathname) {
    throw new Error('TEST_DATABASE_URL must use a separate database.');
  }
}
process.env.DATABASE_URL = target;
process.env.DIRECT_URL = target;

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['tests/integration/**/*.test.ts'],
    environment: 'node',
    globalSetup: ['tests/integration/setup.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});