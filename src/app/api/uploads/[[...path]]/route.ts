import { apiError, apiMember, requireOrigin } from '@/server/http';
import { uploadHttp } from '@/server/upload-http';

export const maxDuration = 120;
type Context = { params: Promise<{ path?: string[] }> };

async function upload(request: Request, { params }: Context) {
  try {
    requireOrigin(request);
    return await uploadHttp(await apiMember(), request, (await params).path ?? []);
  } catch (error) {
    return apiError(error);
  }
}

export { upload as POST, upload as PUT };