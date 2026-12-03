import { handleUpload } from '@vercel/blob/client';
import { z } from 'zod';
import { DomainError } from '@/domain/errors';
import { parse } from '@/domain/validation';
import { env } from '@/lib/env';
import { readJson } from '@/server/http';
import type { Actor } from '@/server/policies';
import { authorizeBlobUpload, finalizeUpload, issueUpload, receiveLocalUpload } from '@/server/services/uploads';

const tokenBody = z.object({
  type: z.literal('blob.generate-client-token'),
  payload: z.object({
    pathname: z.string().min(1).max(256),
    clientPayload: z.string().nullable(),
    multipart: z.boolean(),
  }),
});

export async function uploadHttp(actor: Actor, request: Request, parts: string[]) {
  const [id, operation, extra] = parts;
  if (extra) throw new DomainError('NOT_FOUND');
  const headers = { 'Cache-Control': 'private, no-store' };
  if (request.method === 'PUT' && id && !operation) {
    await receiveLocalUpload(actor, id, new URL(request.url).searchParams.get('sig'), request.body);
    return new Response(null, { status: 204, headers });
  }
  if (request.method !== 'POST') throw new DomainError('NOT_FOUND');
  if (!id) return Response.json(await issueUpload(actor, await readJson(request)), { status: 201, headers });
  if (operation === 'finalize') return Response.json(await finalizeUpload(actor, id), { headers });
  if (operation === 'token' && env.STORAGE_DRIVER === 'blob') {
    const body = parse(tokenBody, await readJson(request));
    const result = await handleUpload({
      body, request, token: env.BLOB_READ_WRITE_TOKEN,
      onBeforeGenerateToken: (pathname) => authorizeBlobUpload(actor, id, pathname),
    });
    return Response.json(result, { headers });
  }
  throw new DomainError('NOT_FOUND');
}