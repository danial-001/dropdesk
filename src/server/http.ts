import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { DomainError } from '@/domain/errors';
import { messages } from '@/domain/messages';
import { env } from '@/lib/env';
import { sessionCookie } from './crypto/session';
import { log } from './log';
import { sessionActor } from './services/auth';

export const getMember = cache(async () => sessionActor((await cookies()).get(sessionCookie)?.value));

export async function requireMember() {
  const actor = await getMember();
  if (!actor) redirect('/login');
  return actor;
}

export async function apiMember() {
  const actor = await getMember();
  if (!actor) throw new DomainError('UNAUTHORIZED');
  return actor;
}

export function ipAddress(input: Headers) {
  const ip = process.env.VERCEL === '1' ? input.get('x-vercel-forwarded-for')?.trim() : '127.0.0.1';
  return ip && isIP(ip) ? ip : 'unknown';
}

export function clientClock(input: Headers) {
  if (env.NODE_ENV === 'production' || !env.RESET_SECRET) return new Date();
  const expected = Buffer.from(env.RESET_SECRET);
  const secret = Buffer.from(input.get('x-dropdesk-test-secret') ?? '');
  const data = input.get('x-dropdesk-test-time');
  if (secret.length !== expected.length || !timingSafeEqual(secret, expected) || !data) return new Date();
  const time = new Date(data);
  return Number.isFinite(time.valueOf()) ? time : new Date();
}

export function requireOrigin(request: Request) {
  if (request.headers.get('origin') !== env.APP_URL) throw new DomainError('NOT_FOUND');
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new DomainError('INVALID_INPUT');
  }
}

export async function errorMessage(error: unknown) {
  if (error instanceof DomainError) return error.message === error.code ? messages[error.code] : error.message;
  log('error', 'request.failed', (await headers()).get('x-request-id') ?? undefined);
  return 'Something went wrong. Please try again.';
}

export async function apiError(error: unknown) {
  const code = error instanceof DomainError ? error.code : 'SERVER_ERROR';
  const statuses: Record<string, number> = { LINK_CLOSED: 404, NOT_FOUND: 404, UNAUTHORIZED: 401, THROTTLED: 429,
    STALE_VERSION: 409, ALREADY_REVIEWED: 409, SLOT_LOCKED: 409, QUOTA_EXCEEDED: 413,
    FILE_SIZE: 413, FILE_TYPE: 415, SERVER_ERROR: 500 };
  const status = statuses[code] ?? 400;
  return Response.json({ code, message: await errorMessage(error) }, {
    status, headers: { 'Cache-Control': 'private, no-store' },
  });
}

export async function pageResource<T>(promise: Promise<T>) {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof DomainError && ['NOT_FOUND', 'INVALID_INPUT'].includes(error.code)) notFound();
    throw error;
  }
}