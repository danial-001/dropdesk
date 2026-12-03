import { z } from 'zod';

const optional = (value: unknown) => value === '' ? undefined : value;
const secret = z.string().min(32);
const postgres = z.url().refine((value) => /^postgres(?:ql)?:\/\//.test(value));
const origin = z.url().refine((value) => {
  const url = new URL(value);
  return ['https:', 'http:'].includes(url.protocol) && value === url.origin;
}, 'Use an HTTP origin without a trailing slash');

export const envSchema = z.object({
  DATABASE_URL: postgres,
  DIRECT_URL: postgres,
  TEST_DATABASE_URL: z.preprocess(optional, postgres.optional()),
  JWT_SECRET: secret,
  LINK_TOKEN_KEY: z.string().refine((value) =>
    /^[A-Za-z0-9+/]{43}=$/.test(value) && Buffer.from(value, 'base64').toString('base64') === value,
    'Use 32 random bytes encoded as base64',
  ),
  APP_URL: origin,
  APP_VERSION: z.string().min(1).default('development'),
  STORAGE_DRIVER: z.enum(['local', 'blob']).default('local'),
  BLOB_READ_WRITE_TOKEN: z.preprocess(optional, z.string().min(1).optional()),
  CRON_SECRET: secret,
  RESET_SECRET: z.preprocess(optional, secret.optional()),
  WORKSPACE_QUOTA_MB: z.coerce.number().int().positive().max(2047).default(200),
  MAX_OPEN_REQUESTS: z.coerce.number().int().positive().default(10),
  RETENTION_DAYS: z.coerce.number().int().positive().default(30),
  DISPLAY_TIMEZONE: z.string().refine((timeZone) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone });
      return true;
    } catch {
      return false;
    }
  }, 'Use an IANA time zone').default('Asia/Karachi'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
}).superRefine((value, context) => {
  const app = new URL(value.APP_URL);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(app.hostname);
  if (value.STORAGE_DRIVER === 'blob' && !value.BLOB_READ_WRITE_TOKEN) {
    context.addIssue({ code: 'custom', path: ['BLOB_READ_WRITE_TOKEN'], message: 'Required for Blob storage' });
  }
  if (value.NODE_ENV === 'production' && !local) {
    if (value.STORAGE_DRIVER !== 'blob' || app.protocol !== 'https:') {
      context.addIssue({ code: 'custom', path: ['APP_URL'], message: 'Hosted production requires HTTPS and private Blob storage' });
    }
    if (value.RESET_SECRET) {
      context.addIssue({ code: 'custom', path: ['RESET_SECRET'], message: 'Remove this local-only value from hosted production' });
    }
  }
});

export function readEnv(source: NodeJS.ProcessEnv) {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))];
    throw new Error(`Invalid DropDesk environment: ${names.join(', ')}`);
  }
  return parsed.data;
}

export const env = readEnv(process.env);
