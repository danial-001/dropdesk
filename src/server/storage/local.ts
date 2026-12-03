import { randomUUID, createHmac, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { link, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { nodeStream, type FileStorage, type StoredBody, type StoredObject } from './types';

export const quarantinePrefix = 'quarantine/';
const missing = (error: unknown) => (error as NodeJS.ErrnoException)?.code === 'ENOENT';

export class LocalStorage implements FileStorage {
  private readonly root: string;

  constructor(root = '.data/storage') {
    this.root = resolve(/*turbopackIgnore: true*/ root);
  }

  private path(key: string) {
    const file = resolve(this.root, key);
    if (!/^[a-zA-Z0-9/_.-]+$/.test(key) || !file.startsWith(this.root + sep)) {
      throw new Error('Invalid storage key');
    }
    return file;
  }

  async get(key: string) {
    const path = this.path(key);
    try {
      const info = await stat(path);
      if (!info.isFile()) return null;
      return { size: info.size, stream: Readable.toWeb(createReadStream(path)) as ReadableStream<Uint8Array> };
    } catch (error) {
      if (missing(error)) return null;
      throw error;
    }
  }

  async put(key: string, body: StoredBody) {
    const path = this.path(key);
    await mkdir(dirname(path), { recursive: true });
    const temporary = path + '.' + randomUUID() + '.part';
    try {
      const data = body instanceof Uint8Array ? body : nodeStream(body);
      await writeFile(temporary, data, { flag: 'wx', mode: 0o600 });
      await link(temporary, path);
    } finally {
      await rm(temporary, { force: true });
    }
  }

  async remove(key: string) {
    await rm(this.path(key), { force: true });
  }

  async *list(prefix: string): AsyncGenerator<StoredObject> {
    const root = this.path(prefix);
    let entries;
    try {
      entries = await readdir(root, { withFileTypes: true, recursive: true });
    } catch (error) {
      if (missing(error)) return;
      throw error;
    }
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const path = resolve(entry.parentPath, entry.name);
      const info = await stat(path).catch((error: unknown) => {
        if (missing(error)) return null;
        throw error;
      });
      if (info) yield { key: path.slice(this.root.length + 1).split(sep).join('/'), modifiedAt: info.mtime };
    }
  }
}

type Ticket = { id: string; quarantineKey: string; declaredBytes: number; expiresAt: Date };

export function localSignature(ticket: Ticket, secret: string) {
  const { id, quarantineKey, declaredBytes, expiresAt } = ticket;
  return createHmac('sha256', secret)
    .update(JSON.stringify([id, quarantineKey, declaredBytes, expiresAt.toISOString()]))
    .digest('base64url');
}

export function validLocalSignature(ticket: Ticket, signature: string | null, secret: string) {
  const expected = localSignature(ticket, secret);
  return !!signature && /^[\w-]{43}$/.test(signature) &&
    timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}