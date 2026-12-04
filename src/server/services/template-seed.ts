import type { SlotKind, SlotInput } from '@/domain/slots';
import { kindInfo } from '@/domain/slots';
import { db } from '@/server/db/client';

function slot(label: string, kind: SlotKind, hint: string, required = true): Omit<SlotInput, 'id'> {
  return { label, kind, hint, required, maxBytes: kindInfo[kind].limit };
}

const templates = [
  {
    systemKey: 'brand-kit',
    name: 'Brand kit',
    description: 'Logos, guidelines, photos and handoff files for a new brand.',
    slots: [
      slot('Primary logo', 'LOGO', 'The main version of your logo.'),
      slot('Brand font', 'FONT', 'Web or desktop font file.'),
      slot('Signed contract', 'DOCUMENT', 'The signed project agreement.'),
      slot('Colour guide', 'DOCUMENT', 'Your brand colours and their values.'),
      slot('Product photos', 'ARCHIVE', 'Photos of your products.'),
      slot('Logo variant', 'LOGO', 'Monochrome or alternate logo.'),
      slot('Brand guide', 'DOCUMENT', 'Your complete brand guidelines.'),
      slot('Copy deck', 'DOCUMENT', 'Approved copy for the project.'),
      slot('Team photos', 'ARCHIVE', 'Photos of your team.', false),
      slot('Icon set', 'LOGO', 'The icons used in your brand.', false),
    ],
  },
  {
    systemKey: 'website-launch',
    name: 'Website launch',
    description: 'Content and assets to prepare a new website.',
    slots: [
      slot('Website logo', 'LOGO', 'Logo for the website.'),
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
      slot('Signed agreement', 'DOCUMENT', 'The signed event agreement.'),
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
