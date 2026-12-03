import { ArrowUpRight, Clock3 } from 'lucide-react';
import Link from 'next/link';
import { dateLabel } from '@/domain/dates';

const texts: Record<string, string> = {
  UPLOADED: 'File uploaded', REPLACED: 'File replaced', ACCEPTED: 'File accepted',
  CHANGES_REQUESTED: 'Changes requested', LINK_CREATED: 'Link shared', LINK_REVOKED: 'Link revoked',
  LINK_EXPIRED: 'Link expired', LINK_EXTENDED: 'Link extended', REQUEST_CLOSED: 'Request closed',
  REQUEST_REOPENED: 'Request reopened',
};

export type ActivityItem = { id: string; type: string; createdAt: Date; requestId: string; data: unknown; request: { title: string } };

export function ActivityList({ entries, timeZone }: { entries: ActivityItem[]; timeZone: string }) {
  if (!entries.length) return <p className="empty-inline">New uploads and review decisions will appear here.</p>;
  return <ul className="activity-list">
    {entries.map((entry) => {
      const data = entry.data;
      const slot = data && typeof data === 'object' && 'slot' in data && typeof data.slot === 'string' ? data.slot : null;
      return <li key={entry.id}>
        <span className="activity-icon"><Clock3 size={17}/></span>
        <div><strong>{texts[entry.type]}</strong><p>{slot ?? entry.request.title}</p></div>
        <time dateTime={entry.createdAt.toISOString()}>{dateLabel(entry.createdAt, timeZone)}</time>
        <Link href={`/requests/${entry.requestId}`} className="icon-button" aria-label={`Open ${entry.request.title}`}><ArrowUpRight size={17}/></Link>
      </li>;
    })}
  </ul>;
}