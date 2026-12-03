import { RequestEditor } from '@/components/request-editor';
import { pageResource, requireMember } from '@/server/http';
import { getRequest } from '@/server/services/requests';

export const metadata = { title: 'Edit request' };
export default async function EditRequest({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireMember();
  const { id } = await params;
  const request = await pageResource(getRequest(actor, id));
  return <RequestEditor requestId={id} hasLogo={!!request.clientLogoKey} initial={{
    title: request.title, clientName: request.clientName, contactName: request.contactName,
    message: request.message, brandColor: request.brandColor, dueDate: request.dueAt?.toISOString().slice(0, 10) ?? '',
    slots: request.slots.map(({ id, label, hint, kind, allowedTypes, maxBytes, required, state }) => ({
      id, label, hint, kind, allowedTypes, maxBytes, required, locked: state !== 'MISSING',
    })),
  }}/>;
}