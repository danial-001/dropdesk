import { apiError } from '@/server/http';
import { sweep } from '@/server/services/purge';

export const maxDuration = 120;
export async function GET(request: Request) {
  try {
    const header = request.headers.get('authorization') ?? '';
    await sweep(header.startsWith('Bearer ') ? header.slice(7) : null);
    return Response.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}