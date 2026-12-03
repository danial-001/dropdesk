import { DomainError } from './errors';

export const MiB = 1024 * 1024;
export const dayMs = 86_400_000;

export function assertQuota(usedBytes: number, incomingBytes: number, quotaMb: number) {
  if (usedBytes + incomingBytes > quotaMb * MiB) throw new DomainError('QUOTA_EXCEEDED');
}

export function assertOpenLimit(open: number, limit: number) {
  if (open >= limit) throw new DomainError('REQUEST_LIMIT');
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MiB) return `${(bytes / 1024).toFixed(bytes % 1024 === 0 ? 0 : 1)} KB`;
  return `${(bytes / MiB).toFixed(bytes % MiB === 0 ? 0 : 1)} MB`;
}