import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebStream } from 'node:stream/web';

export type StoredBody = ReadableStream<Uint8Array> | Uint8Array;
export type StoredFile = { stream: ReadableStream<Uint8Array>; size: number };
export type StoredObject = { key: string; modifiedAt: Date };

export interface FileStorage {
  get(key: string): Promise<StoredFile | null>;
  put(key: string, body: StoredBody): Promise<void>;
  remove(key: string): Promise<void>;
  list(prefix: string): AsyncIterable<StoredObject>;
}

export function nodeStream(stream: ReadableStream<Uint8Array>) {
  // Node and DOM declarations differ for BYOB readers. This adapter uses the default reader.
  return Readable.fromWeb(stream as unknown as NodeWebStream<Uint8Array>);
}