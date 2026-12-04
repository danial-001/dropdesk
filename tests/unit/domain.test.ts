import { describe, expect, it } from 'vitest';
import { contrast, readableBrand } from '@/domain/colour';
import { expiresAfter, expiryText, isLinkOpen } from '@/domain/dates';
import { assertOpenLimit, assertQuota, MiB } from '@/domain/limits';
import { progress, slotInput, transition } from '@/domain/slots';
import { attachment, cleanFileName, originalName, slug, uniqueName } from '@/server/files/names';

describe('slot decisions', () => {
  it.each(['MISSING', 'UPLOADED', 'NEEDS_CHANGES'] as const)('can upload to %s', (state) => {
    expect(transition(state, 'upload')).toBe('UPLOADED');
  });
  it('locks accepted uploads and requires an uploaded version to review', () => {
    expect(() => transition('ACCEPTED', 'upload')).toThrow('SLOT_LOCKED');
    expect(() => transition('MISSING', 'accept')).toThrow('ALREADY_REVIEWED');
    expect(transition('UPLOADED', 'accept')).toBe('ACCEPTED');
    expect(transition('UPLOADED', 'requestChanges')).toBe('NEEDS_CHANGES');
  });
  it('counts returned files as received without mixing review states', () => {
    expect(progress([{ state: 'NEEDS_CHANGES' }, { state: 'MISSING' }, { state: 'ACCEPTED' }])).toEqual({
      received: 2, total: 3, UPLOADED: 0, ACCEPTED: 1, NEEDS_CHANGES: 1, MISSING: 1,
    });
  });
  it('validates slot size independently of category', () => {
    const slot = { label: 'Contract', hint: '', kind: 'DOCUMENT', maxBytes: MiB, required: true };
    expect(slotInput.safeParse(slot).success).toBe(true);
    expect(slotInput.safeParse({ ...slot, maxBytes: 50 * MiB + 1 }).success).toBe(false);
  });
});

it('caps expiry and checks at the exact instant', () => {
  const now = new Date('2026-12-03T20:00:00Z');
  const expiresAt = expiresAfter(now, 7);
  expect(expiryText(expiresAt, now, 'Asia/Karachi')).toBe('Link expires in 7 days');
  expect(isLinkOpen({ expiresAt, revokedAt: null }, expiresAt)).toBe(false);
  expect(isLinkOpen({ expiresAt, revokedAt: now }, now)).toBe(false);
  expect(() => expiresAfter(now, 31)).toThrow();
});

it('labels a partial day based on the workspace time zone', () => {
  const now = new Date('2026-12-03T18:30:00Z');
  const expire = new Date('2026-12-03T20:00:00Z');
  expect(expiryText(expire, now, 'UTC')).toBe('Link expires today');
  expect(expiryText(expire, now, 'Asia/Karachi')).toBe('Link expires in 1 day');
});

it.each(['#0e5552', '#CFD661', '#777777', '#FFFFFF', '#000000'])('ensures AA for %s', (color) => {
  const { background, foreground } = readableBrand(color);
  expect(contrast(background, foreground)).toBeGreaterThanOrEqual(4.5);
});

it('darkens a middle value when neither foreground passes', () => {
  expect(readableBrand('#777777').darkened).toBe(true);
  expect(readableBrand('#CFD661').darkened).toBe(false);
});

it('uses detected formats and unique safe ZIP names', () => {
  expect(slug('Café Lumen')).toBe('cafe-lumen');
  expect(originalName('C:\\temp\\résumé.pdf')).toBe('résumé.pdf');
  expect(cleanFileName('../Primary logo', 'SVG')).toBe('primary-logo.svg');
  const used = new Set(['primary-logo.svg']);
  expect(uniqueName('primary-logo.svg', used)).toBe('primary-logo-2.svg');
  expect(attachment('résumé.pdf')).toContain("filename*=UTF-8''r%C3%A9sum%C3%A9.pdf");
});

it('enforces storage and open request ceilings at their boundaries', () => {
  expect(() => assertQuota(MiB - 1, 1, 1)).not.toThrow();
  expect(() => assertQuota(MiB, 1, 1)).toThrow('QUOTA_EXCEEDED');
  expect(() => assertOpenLimit(10, 10)).toThrow('REQUEST_LIMIT');
});
