import { Folder, LockKeyhole, Plus, Search } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { Segments } from '@/components/slot-visuals';
import { dateLabel, expiryText } from '@/domain/dates';
import { progress } from '@/domain/slots';
import { env } from '@/lib/env';
import { requireMember } from '@/server/http';
import { listRequests } from '@/server/services/requests';

export const metadata = { title: 'Requests' };
export default async function Requests({ searchParams }: { searchParams: Promise<{ state?: string; q?: string }> }) {
  const actor = await requireMember();
  const { state, q } = await searchParams;
  const status = state === 'closed' ? 'CLOSED' : 'OPEN';
  const search = typeof q === 'string' ? q.slice(0, 120) : '';
  const requests = await listRequests(actor, { state: status, search });
  const now = new Date();
  return <div className="page-content stack">
    <div className="page-heading"><h1>Requests</h1><Link className="button primary" href="/requests/new"><Plus size={18}/> New request</Link></div>
    <div className="filter-row">
      <nav className="tabs" aria-label="Request status">
        {['open','closed'].map((value) => <Link key={value} href={`/requests?${new URLSearchParams({ state: value, q: search })}`}
          aria-current={value.toUpperCase() === status ? 'page' : undefined}>{value === 'open' ? 'Open' : 'Closed'}</Link>)}
      </nav>
      <form action="/requests" className="filter-search" role="search">
        <input type="hidden" name="state" value={status.toLowerCase()}/>
        <label className="sr-only" htmlFor="request-query">Search requests</label>
        <input id="request-query" name="q" placeholder="Search requests…" defaultValue={search} maxLength={120}/>
        <button className="icon-button" aria-label="Search"><Search size={18}/></button>
      </form>
    </div>
    {requests.length ? <ul className="request-list">{requests.map((request) => {
      const total = progress(request.slots);
      const link = request.links[0];
      return <li key={request.id} className="request-row">
        <span className="request-icon">{request.clientLogoKey
          ? <Image src={`/api/logo/${request.id}`} alt="" width={36} height={36} unoptimized/>
          : <Folder size={20} aria-hidden="true"/>}</span>
        <div><Link href={`/requests/${request.id}`}><strong>{request.title}</strong></Link><p>{request.clientName}</p></div>
        <div className="request-progress"><Segments slots={request.slots} compact/><small>{total.received} of {total.total} received</small></div>
        <div className="request-due">{request.dueAt ? `Due ${dateLabel(request.dueAt, 'UTC')}` : 'No due date'}</div>
        <span className="link-state"><LockKeyhole size={16}/>{link ? expiryText(link.expiresAt, now, env.DISPLAY_TIMEZONE) : 'No active link'}</span>
      </li>;
    })}</ul> : <section className="empty-state"><Folder size={30}/><h2>{search ? 'No matching requests' : `No ${status.toLowerCase()} requests yet`}</h2><p>{search ? 'Try another client name or request title.' : 'Requests appear here as you collect files.'}</p></section>}
  </div>;
}