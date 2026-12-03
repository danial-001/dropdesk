import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export const tokenInput = z.string().regex(/^[A-Za-z0-9_-]{43}$/).refine((token) => (
  Buffer.from(token, 'base64url').toString('base64url') === token
));

export function generateLinkToken() {
  return randomBytes(32).toString('base64url');
}

export function hashLinkToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export function matchesTokenHash(stored: string, hash: string) {
  return stored.length === hash.length && timingSafeEqual(Buffer.from(stored), Buffer.from(hash));
}

export function encryptLinkToken(token: string, key: string, linkId: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'base64'), iv);
  cipher.setAAD(Buffer.from(linkId));
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url');
}

export function decryptLinkToken(encoded: string, key: string, linkId: string) {
  const data = Buffer.from(encoded, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'base64'), data.subarray(0, 12));
  decipher.setAAD(Buffer.from(linkId));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
}