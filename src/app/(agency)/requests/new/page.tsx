import { RequestEditor } from '@/components/request-editor';
import { requireMember } from '@/server/http';
import { listTemplates } from '@/server/services/templates';

export const metadata = { title: 'New request' };
export default async function NewRequest({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const actor = await requireMember();
  const [templates, query] = await Promise.all([listTemplates(actor), searchParams]);
  return <RequestEditor templates={templates} templateId={query.template}/>;
}