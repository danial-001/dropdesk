import { SignJWT, jwtVerify } from 'jose';
import { z } from 'zod';

export const sessionCookie = 'dropdesk_token';
export const sessionTtl = 7 * 86400;
const issuer = 'dropdesk';
const audience = 'dropdesk-web';
const userId = z.uuid();
const key = (secret: string) => new TextEncoder().encode(secret);

export function signSession(id: string, secret: string, now = new Date()) {
  const issuedAt = Math.floor(now.getTime() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(userId.parse(id))
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + sessionTtl)
    .sign(key(secret));
}

export async function validateSession(token: string, secret: string, now = new Date()) {
  try {
    const { payload } = await jwtVerify(token, key(secret), {
      algorithms: ['HS256'], issuer, audience, currentDate: now, requiredClaims: ['sub', 'exp', 'iat'],
    });
    return userId.safeParse(payload.sub).data ?? null;
  } catch {
    return null;
  }
}