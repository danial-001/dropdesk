import { del, get, list, put } from '@vercel/blob';
import type { FileStorage, StoredBody, StoredObject } from './types';

export class BlobStorage implements FileStorage {
  constructor(private readonly token: string) {}

  async get(key: string) {
    const result = await get(key, { access: 'private', token: this.token, useCache: false });
    return result?.statusCode === 200 ? { size: result.blob.size, stream: result.stream } : null;
  }

  async put(key: string, body: StoredBody) {
    await put(key, body instanceof Uint8Array ? Buffer.from(body) : body, {
      token: this.token, access: 'private', contentType: 'application/octet-stream',
      addRandomSuffix: false, allowOverwrite: false, cacheControlMaxAge: 60,
    });
  }

  async remove(key: string) {
    await del(key, { token: this.token });
  }

  async *list(prefix: string): AsyncGenerator<StoredObject> {
    let cursor: string | undefined;
    do {
      const page = await list({ token: this.token, prefix, cursor });
      for (const blob of page.blobs) yield { key: blob.pathname, modifiedAt: blob.uploadedAt };
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  }
}