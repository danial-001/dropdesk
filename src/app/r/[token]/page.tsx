import { headers } from 'next/headers';
import { ClientPortal, LinkClosed } from '@/components/client-portal';
import { readableBrand } from '@/domain/colour';
import { dateLabel } from '@/domain/dates';
import { DomainError } from '@/domain/errors';
import { env } from '@/lib/env';
import { clientClock, ipAddress } from '@/server/http';
import { resolve } from '@/server/services/links';
import { getRequest } from '@/server/services/requests';

export const metadata = { title: 'Upload your files', robots: { index: false, follow: false } };

async function loadClientRequest(token: string) {
  const requestHeaders = await headers();
  try {
    const actor = await resolve(token, ipAddress(requestHeaders), clientClock(requestHeaders));
    return { request: await getRequest(actor, actor.requestId), throttled: false };
  } catch (error) {
    if (error instanceof DomainError) return { request: null, throttled: error.code === 'THROTTLED' };
    throw error;
  }
}

export default async function ClientPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { request, throttled } = await loadClientRequest(token);
  const expires = request?.links[0]?.expiresAt;
  if (!request || !expires) return <LinkClosed throttled={throttled}/>;
  return <ClientPortal token={token} name={request.clientName} contact={request.contactName}
    message={request.message} logo={!!request.clientLogoKey} colour={readableBrand(request.brandColor)}
    expiry={dateLabel(expires, env.DISPLAY_TIMEZONE)} due={request.dueAt ? dateLabel(request.dueAt, 'UTC') : null}
    slots={request.slots.map(({ id, label, hint, kind, state, maxBytes, allowedTypes, required, changeNote, currentVersion }) => ({
      id, label, hint, kind, state, maxBytes, allowedTypes, required, changeNote, filename: currentVersion?.originalName ?? null,
    }))}/>;
}