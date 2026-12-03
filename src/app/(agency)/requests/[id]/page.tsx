import { ActivityList } from '@/components/activity-list';
import { RequestDetail } from '@/components/request-detail';
import { expiryText } from '@/domain/dates';
import { env } from '@/lib/env';
import { pageResource, requireMember } from '@/server/http';
import { listActivity } from '@/server/services/activity';
import { currentLink } from '@/server/services/links';
import { getRequest } from '@/server/services/requests';
import { getReviewHistory } from '@/server/services/review';

type Page = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ review?: string; logo?: string }>;
};

export const metadata = { title: 'Request' };
export default async function RequestPage({ params, searchParams }: Page) {
  const actor = await requireMember();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const request = await pageResource(getRequest(actor, id));
  const review = request.slots.find((slot) => slot.id === query.review)?.id;
  const [link, history, activity] = await Promise.all([
    currentLink(actor, id),
    review ? getReviewHistory(actor, review) : null,
    listActivity(actor, id),
  ]);
  const timeZone = env.DISPLAY_TIMEZONE;
  return (
    <RequestDetail
      request={{
        id,
        title: request.title,
        clientName: request.clientName,
        contactName: request.contactName,
        message: request.message,
        dueAt: request.dueAt,
        closed: request.status === 'CLOSED',
      }}
      slots={request.slots.map(({ id, label, hint, kind, state, changeNote, currentVersion }) => ({
        id,
        label,
        hint,
        kind,
        state,
        changeNote: changeNote ?? (id === review ? (history?.lastNote ?? null) : null),
        current: currentVersion && {
          id: currentVersion.id,
          originalName: currentVersion.originalName,
          thumbnail: !!currentVersion.thumbnailKey,
        },
      }))}
      versions={(history?.versions ?? []).map(({ thumbnailKey, ...version }) => ({
        ...version,
        thumbnail: !!thumbnailKey,
      }))}
      review={review}
      url={link?.token ? `${env.APP_URL}/r/${link.token}` : undefined}
      expiry={
        request.status === 'CLOSED'
          ? 'Request closed'
          : link
            ? expiryText(link.expiresAt, new Date(), timeZone)
            : 'No active link'
      }
      timeZone={timeZone}
      logoFailed={query.logo === 'retry'}
      activity={<ActivityList entries={activity} timeZone={timeZone} />}
    />
  );
}
