import { env } from '@/lib/env';
import { BlobStorage } from './blob';
import { LocalStorage } from './local';

export const storage = env.STORAGE_DRIVER === 'blob' && env.BLOB_READ_WRITE_TOKEN
  ? new BlobStorage(env.BLOB_READ_WRITE_TOKEN)
  : new LocalStorage();