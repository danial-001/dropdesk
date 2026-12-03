import { DomainError } from '@/domain/errors';
import { apiError, clientClock, ipAddress, requireOrigin } from '@/server/http';
import { uploadHttp } from '@/server/upload-http';
import { thumbnail } from '@/server/services/files';
import { readLogo } from '@/server/services/logos';
import { resolve } from '@/server/services/links';
import { discardClosedUpload } from '@/server/services/uploads';

export const maxDuration = 120;
type Context = { params: Promise<{ token: string; path: string[] }> };

async function upload(request: Request, { params }: Context) {
  const { token, path } = await params;
  try {
    requireOrigin(request);
    if (path[0] !== 'uploads') throw new DomainError('NOT_FOUND');
    const actor = await resolve(token, ipAddress(request.headers), clientClock(request.headers));
    return await uploadHttp(actor, request, path.slice(1));
  } catch (error) {
    if (error instanceof DomainError && error.code === 'LINK_CLOSED' && path[2] === 'finalize') {
      await discardClosedUpload(token, path[1]).catch(() => {});
    }
    return apiError(error);
  }
}

export { upload as POST, upload as PUT };

export async function GET(request: Request, { params }: Context) {
  const {
    token,
    path: [resource, id, extra],
  } = await params;
  try {
    if (extra || (resource === 'logo' && id) || !['thumbs', 'logo'].includes(resource))
      throw new DomainError('NOT_FOUND');
    const actor = await resolve(token, ipAddress(request.headers), clientClock(request.headers));
    const file =
      resource === 'thumbs' ? await thumbnail(actor, id) : await readLogo(actor, actor.requestId);
    return new Response(file.stream, { headers: file.headers });
  } catch (error) {
    return apiError(error);
  }
}
