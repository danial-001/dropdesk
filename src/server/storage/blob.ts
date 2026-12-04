import { del, get, head, list, put } from '@vercel/blob';
import type { FileStorage, StoredBody, StoredObject } from './types';

export class BlobStorage implements FileStorage {
  constructor(private readonly token: string) {}

  async get(key: string) {
    const result = await get(key, {
      access: 'private', token: this.token, useCache: false,
      headers: { 'Accept-Encoding': 'identity' },
    });
    if (result?.statusCode !== 200) return null;
    const encoding = result.headers.get('content-encoding');
    if (result.headers.has('content-length') && (!encoding || encoding === 'identity')) {
      return { size: result.blob.size, stream: result.stream };
    }
    // A compressed or chunked response can omit the original file length.
    try {
      const metadata = await head(key, { token: this.token });
      return { size: metadata.size, stream: result.stream };
    } catch (error) {
      await result.stream.cancel().catch(() => {});
      throw error;
    }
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
