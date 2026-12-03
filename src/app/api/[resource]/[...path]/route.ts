import { DomainError } from '@/domain/errors';
import { apiError, apiMember } from '@/server/http';
import { acceptedZip, originalFile, thumbnail } from '@/server/services/files';
import { readLogo } from '@/server/services/logos';

type Context = { params: Promise<{ resource: string; path: string[] }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const { resource, path: [id, operation, extra] } = await params;
    if (extra) throw new DomainError('NOT_FOUND');
    const actor = await apiMember();
    let file;
    if (!operation && resource === 'files') file = await originalFile(actor, id);
    else if (!operation && resource === 'thumbs') file = await thumbnail(actor, id);
    else if (!operation && resource === 'logo') file = await readLogo(actor, id === 'workspace' ? undefined : id);
    else if (resource === 'requests' && operation === 'accepted.zip') file = await acceptedZip(actor, id);
    else throw new DomainError('NOT_FOUND');
    return new Response(file.stream, { headers: file.headers });
  } catch (error) {
    return apiError(error);
  }
}