import { randomBytes, randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import { expect, it } from 'vitest';
import { decryptLinkToken, encryptLinkToken, generateLinkToken, hashLinkToken, matchesTokenHash, tokenInput } from '@/server/crypto/link-tokens';
import { signSession, validateSession } from '@/server/crypto/session';

it('generates, hashes and encrypts a canonical 32-byte share token', () => {
  const key = randomBytes(32).toString('base64');
  const id = randomUUID();
  const token = generateLinkToken();
  const hash = hashLinkToken(token);
  const encrypted = encryptLinkToken(token, key, id);
  expect(tokenInput.parse(token)).toBe(token);
  expect(Buffer.from(token, 'base64url').byteLength).toBe(32);
  expect(matchesTokenHash(hash, hash)).toBe(true);
  expect(matchesTokenHash(hash, hashLinkToken(generateLinkToken()))).toBe(false);
  expect(encrypted).not.toContain(token);
  expect(encryptLinkToken(token, key, id)).not.toBe(encrypted);
  expect(decryptLinkToken(encrypted, key, id)).toBe(token);
  expect(() => decryptLinkToken(encrypted, key, randomUUID())).toThrow();
});

it('accepts only properly signed sessions for the app and time window', async () => {
  const user = randomUUID();
  const key = randomBytes(32).toString('base64url');
  const now = new Date('2026-12-03T10:00:00Z');
  const valid = await signSession(user, key, now);
  const [head, body, signature] = valid.split('.');
  const tampered = [head, body, (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1)].join('.');
  const unsigned = [Buffer.from('{"alg":"none"}').toString('base64url'), body, ''].join('.');
  const foreign = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' })
    .setIssuer('dropdesk').setAudience('another-app').setSubject(user)
    .setIssuedAt().setExpirationTime('7d').sign(new TextEncoder().encode(key));
  expect(await validateSession(valid, key, now)).toBe(user);
  for (const token of [tampered, unsigned, foreign]) expect(await validateSession(token, key, now)).toBeNull();
  expect(await validateSession(valid, key, new Date('2026-12-10T10:00:00Z'))).toBeNull();
});