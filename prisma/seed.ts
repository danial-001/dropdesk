import 'dotenv/config';
import { db } from '@/server/db/client';
import { seedTemplates } from '@/server/services/template-seed';

try {
  await seedTemplates();
  console.log('DropDesk system templates seeded.');
} finally {
  await db.$disconnect();
}