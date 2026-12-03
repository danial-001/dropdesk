import { ArrowUpRight, Clock3, FolderOpen, Inbox, Plus } from 'lucide-react';
import Link from 'next/link';
import { ActivityList } from '@/components/activity-list';
import { Segments } from '@/components/slot-visuals';
import { dateLabel } from '@/domain/dates';
import { env } from '@/lib/env';
import { requireMember } from '@/server/http';
import { overview } from '@/server/services/activity';

export const metadata = { title: 'Overview' };
export default async function Overview() {
  const actor = await requireMember();
  const data = await overview(actor);
  const stats = [
    { label: 'Open requests', count: data.open, icon: FolderOpen },
    { label: 'Files to review', count: data.review, icon: Inbox },
    { label: 'Links expiring in 48 hours', count: data.expiring, icon: Clock3 },
  ];
  return <div className="page-content stack">
    <div className="page-heading"><h1>Overview</h1><Link href="/requests/new" className="button primary"><Plus size={18}/> New request</Link></div>
    <div className="stat-grid">{stats.map(({ icon: Icon, label, count }) =>
      <section className="surface stat" key={label}><span className="stat-icon"><Icon size={22}/></span><strong>{count}</strong><h2>{label}</h2></section>
    )}</div>
    <div className="overview-grid">
      <section className="surface section"><h2>Needs your attention</h2>
        {data.attention.length ? <ul className="request-shortlist">{data.attention.map((request) => <li key={request.id}>
          <Link href={`/requests/${request.id}`}>
            <strong>{request.title}</strong><span>{request.clientName}{request.dueAt ? ` · Due ${dateLabel(request.dueAt, 'UTC')}` : ''}</span>
            <Segments slots={request.slots} compact/><ArrowUpRight size={17} aria-hidden="true"/>
          </Link>
        </li>)}</ul> : <div className="empty-inline"><p>You’re all caught up.</p><Link href="/requests">View requests</Link></div>}
      </section>
      <section className="surface section"><h2>Recent activity</h2><ActivityList entries={data.activity} timeZone={env.DISPLAY_TIMEZONE}/></section>
    </div>
  </div>;
}