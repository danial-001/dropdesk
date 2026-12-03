import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { env } from '@/lib/env';

export default async function setup() {
  const target = new URL(env.DIRECT_URL);
  const name = target.pathname.slice(1);
  if (!/^[a-z0-9_]+_test$/.test(name)) throw new Error('Integration tests require a _test database.');
  const adminUrl = new URL(target);
  adminUrl.pathname = '/postgres';
  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  try {
    const check = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (!check.rowCount) await admin.query(`CREATE DATABASE "${name}"`);
  } finally {
    await admin.end();
  }
  execFileSync(process.execPath, [resolve('node_modules/prisma/build/index.js'), 'migrate', 'deploy'], {
    env: process.env,
    stdio: 'inherit',
  });
}