import { z } from 'zod';
import { dayMs } from './limits';

export const expiryDays = z.number().int().min(1).max(30);

export function expiresAfter(now: Date, days: number) {
  return new Date(now.getTime() + expiryDays.parse(days) * dayMs);
}

export function isLinkOpen(link: { expiresAt: Date; revokedAt: Date | null }, now: Date) {
  return link.revokedAt === null && link.expiresAt.getTime() > now.getTime();
}

function localDay(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    year: 'numeric', month: 'numeric', day: 'numeric', timeZone,
  }).formatToParts(date);
  const number = (part: string) => Number(parts.find(({ type }) => type === part)?.value);
  return Date.UTC(number('year'), number('month') - 1, number('day')) / dayMs;
}

export function expiryText(expiresAt: Date, now: Date, timeZone: string) {
  if (expiresAt <= now) return 'Link expired';
  const days = localDay(expiresAt, timeZone) - localDay(now, timeZone);
  if (days === 0) return 'Link expires today';
  return `Link expires in ${days} ${days === 1 ? 'day' : 'days'}`;
}

export function dateLabel(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone }).format(date);
}