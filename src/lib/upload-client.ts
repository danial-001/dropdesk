import { upload } from '@vercel/blob/client';
import { z } from 'zod';

const target = z.discriminatedUnion('driver', [
  z.object({ driver: z.literal('local'), id: z.uuid(), signature: z.string() }),
  z.object({ driver: z.literal('blob'), id: z.uuid(), pathname: z.string() }),
]);
const failure = z.object({ code: z.string(), message: z.string() });
const fallback = 'The file couldn’t be uploaded. Try again.';
const idleTimeoutMs = 60_000;

export type UploadProgress =
  | { phase: 'preparing' | 'finishing' }
  | { phase: 'uploading'; percent: number };

export class UploadError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

async function read(response: Response) {
  const data: unknown = await response.json().catch(() => null);
  if (response.ok) return data;
  const error = failure.safeParse(data);
  throw new UploadError(error.data?.code ?? 'UPLOAD_FAILED', error.data?.message ?? fallback);
}

async function putLocal(url: string, file: File, signal: AbortSignal, progress: (percent: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    signal.throwIfAborted();
    signal.addEventListener('abort', abort, { once: true });
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = ({ loaded, total }) => { if (total) progress(Math.round(loaded / total * 100)); };
    xhr.onload = () => {
      if (xhr.status === 204) resolve();
      else {
        try {
          const error = failure.parse(JSON.parse(xhr.responseText));
          reject(new UploadError(error.code, error.message));
        } catch { reject(new Error(fallback)); }
      }
    };
    xhr.onerror = () => reject(new Error(fallback));
    xhr.onabort = () => reject(new DOMException('Upload canceled', 'AbortError'));
    xhr.onloadend = () => signal.removeEventListener('abort', abort);
    xhr.send(file);
  });
}

export async function uploadFile(base: string, slotId: string, file: File, signal: AbortSignal, progress: (event: UploadProgress) => void) {
  const transfer = new AbortController();
  const abort = () => transfer.abort(signal.reason);
  const timeout = new UploadError('UPLOAD_TIMEOUT', 'The upload stopped responding. Try again.');
  let timer: ReturnType<typeof setTimeout> | undefined;
  function update(event: UploadProgress) {
    clearTimeout(timer);
    timer = setTimeout(() => transfer.abort(timeout), event.phase === 'finishing' ? 125_000 : idleTimeoutMs);
    progress(event);
  }
  const sent = (percent: number) => update({ phase: 'uploading', percent: Math.min(99, Math.max(0, Math.round(percent))) });
  signal.throwIfAborted();
  signal.addEventListener('abort', abort, { once: true });
  try {
    update({ phase: 'preparing' });
    const destination = target.parse(await read(await fetch(base, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: transfer.signal,
      body: JSON.stringify({ slotId, name: file.name, bytes: file.size }),
    })));
    const url = `${base}/${destination.id}`;
    if (destination.driver === 'local') {
      await putLocal(`${url}?sig=${destination.signature}`, file, transfer.signal, sent);
    } else {
      await upload(destination.pathname, file, {
        access: 'private', contentType: 'application/octet-stream',
        handleUploadUrl: `${url}/token`, abortSignal: transfer.signal,
        multipart: file.size > 8 * 1024 * 1024, onUploadProgress: ({ percentage }) => sent(percentage),
      });
    }
    update({ phase: 'finishing' });
    return await read(await fetch(`${url}/finalize`, { method: 'POST', signal: transfer.signal }));
  } catch (error) {
    throw transfer.signal.aborted ? transfer.signal.reason : error;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}
