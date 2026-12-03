import { clearUnread } from '@/app/actions';
import { ActivityList } from '@/components/activity-list';
import { env } from '@/lib/env';
import { requireMember } from '@/server/http';
import { listActivity } from '@/server/services/activity';

export const metadata = { title: 'Activity' };
export default async function Activity() {
  const actor = await requireMember();
  const entries = await listActivity(actor);
  return <div className="page-content stack">
    <div className="page-heading"><h1>Activity</h1><form action={clearUnread}><button className="button secondary">Mark all as read</button></form></div>
    <section className="surface section"><ActivityList entries={entries} timeZone={env.DISPLAY_TIMEZONE}/></section>
  </div>;
}