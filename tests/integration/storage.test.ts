import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BlobStorage } from '@/server/storage/blob';
import { LocalStorage } from '@/server/storage/local';
import type { FileStorage } from '@/server/storage/types';
import { env } from '@/lib/env';

function contract(storage: () => FileStorage) {
  it('writes, streams, lists and removes a private storage object', async () => {
    const store = storage();
    const folder = `contract/${randomUUID()}/`;
    const key = folder + 'object';
    const data = Buffer.from('DropDesk storage contract');
    try {
      expect(await store.get(key)).toBeNull();
      await store.put(key, data);
      await expect(store.put(key, data)).rejects.toThrow();
      const stored = await store.get(key);
      expect(stored?.size).toBe(data.length);
      expect(await new Response(stored?.stream).text()).toBe(data.toString());
      expect((await Array.fromAsync(store.list(folder))).map(({ key }) => key)).toEqual([key]);
    } finally {
      await store.remove(key);
    }
    expect(await store.get(key)).toBeNull();
  });
}

describe('local storage contract', () => {
  let path: string;
  beforeAll(async () => { path = await mkdtemp(join(tmpdir(), 'dropdesk-contract-')); });
  afterAll(async () => { if (path) await rm(path, { recursive: true, force: true }); });
  contract(() => new LocalStorage(path));
});

describe.skipIf(!env.BLOB_READ_WRITE_TOKEN)('private Blob storage contract', () => {
  contract(() => new BlobStorage(env.BLOB_READ_WRITE_TOKEN!));

  it('reports the original byte length for compressible private objects', async () => {
    const store = new BlobStorage(env.BLOB_READ_WRITE_TOKEN!);
    const key = `contract/${randomUUID()}/compressible`;
    const data = Buffer.alloc(9 * 1024 * 1024, 1);
    try {
      await store.put(key, data);
      const stored = await store.get(key);
      expect(stored?.size).toBe(data.length);
      const uploaded = Buffer.from(await new Response(stored?.stream).arrayBuffer());
      expect(uploaded.equals(data)).toBe(true);
    } finally {
      await store.remove(key);
    }
  });
});
