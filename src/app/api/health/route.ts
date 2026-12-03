import { env } from '@/lib/env';
import { checkDatabase } from '@/server/services/health';

export async function GET() {
  const ready = await checkDatabase();
  const status = ready ? 'ok' : 'degraded';
  return Response.json({ status, version: env.APP_VERSION, database: ready ? 'reachable' : 'unreachable' }, {
    status: ready ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}