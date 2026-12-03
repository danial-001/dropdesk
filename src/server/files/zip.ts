import { Readable } from 'node:stream';
import { ZipFile } from 'yazl';
import { nodeStream, type FileStorage } from '@/server/storage/types';

export function streamZip(storage: FileStorage, entries: readonly { key: string; name: string }[]) {
  const zip = new ZipFile();
  const output = zip.outputStream as Readable;
  zip.on('error', (error) => output.destroy(error));
  for (const { key, name } of entries) {
    zip.addReadStreamLazy(name, { compress: false }, (done) => {
      storage.get(key).then((file) => {
        if (!file) throw new Error('A stored file could not be read.');
        done(null, nodeStream(file.stream));
      }).catch((error: Error) => output.destroy(error));
    });
  }
  zip.end();
  return Readable.toWeb(output) as ReadableStream<Uint8Array>;
}