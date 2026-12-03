import type { SlotKind, SlotInput } from '@/domain/slots';
import { kindInfo } from '@/domain/slots';
import { db } from '@/server/db/client';

function slot(label: string, kind: SlotKind, hint: string, required = true, allowedTypes = kindInfo[kind].types): Omit<SlotInput, 'id'> {
  return { label, kind, hint, required, maxBytes: kindInfo[kind].limit, allowedTypes: [...allowedTypes] };
}

const templates = [
  {
    systemKey: 'brand-kit',
    name: 'Brand kit',
    description: 'Logos, guidelines, photos and handoff files for a new brand.',
    slots: [
      slot('Primary logo', 'LOGO', 'Vector logo in SVG or PDF.', true, ['SVG', 'PDF']),
      slot('Brand font', 'FONT', 'Web or desktop font file.'),
      slot('Signed contract', 'DOCUMENT', 'One signed PDF.', true, ['PDF']),
      slot('Colour guide', 'DOCUMENT', 'Brand colours as a PDF.', true, ['PDF']),
      slot('Product photos', 'ARCHIVE', 'Product photos in one ZIP.'),
      slot('Logo variant', 'LOGO', 'Monochrome or alternate logo.', true, ['SVG', 'PDF']),
      slot('Brand guide', 'DOCUMENT', 'Complete guidelines in a PDF.', true, ['PDF']),
      slot('Copy deck', 'DOCUMENT', 'Approved copy in DOCX or PDF.', true, ['DOCX', 'PDF']),
      slot('Team photos', 'ARCHIVE', 'Team photographs in one ZIP.', false),
      slot('Icon set', 'LOGO', 'Vector icons as an SVG.', false, ['SVG']),
    ],
  },
  {
    systemKey: 'website-launch',
    name: 'Website launch',
    description: 'Content and assets to prepare a new website.',
    slots: [
      slot('Website logo', 'LOGO', 'Vector logo in SVG.'),
      slot('Homepage image', 'IMAGE', 'Full-resolution image for the homepage.'),
      slot('Page copy', 'DOCUMENT', 'Approved copy for each page.'),
      slot('Web font', 'FONT', 'Font file licensed for the web.', false),
    ],
  },
  {
    systemKey: 'event-photography',
    name: 'Event photography',
    description: 'The documents and references for a photography brief.',
    slots: [
      slot('Event brief', 'DOCUMENT', 'Location, contact and schedule.'),
      slot('Shot list', 'DOCUMENT', 'Required people and moments.'),
      slot('Reference image', 'IMAGE', 'One reference for the requested style.', false),
      slot('Signed agreement', 'DOCUMENT', 'One signed PDF.', true, ['PDF']),
    ],
  },
];

export async function seedTemplates() {
  await db.$transaction(templates.map(({ slots, ...template }) => {
    const rows = slots.map((data, position) => ({ ...data, position }));
    return db.template.upsert({
      where: { systemKey: template.systemKey },
      create: { ...template, slots: { create: rows } },
      update: { name: template.name, description: template.description, slots: { deleteMany: {}, create: rows } },
    });
  }));
}