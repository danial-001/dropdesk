'use client';

import * as Menu from '@radix-ui/react-dropdown-menu';
import * as Tabs from '@radix-ui/react-tabs';
import * as ToggleGroup from '@radix-ui/react-toggle-group';
import { ArrowUpRight, Download, Grid2X2, List, LockKeyhole, MoreHorizontal } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { dateLabel } from '@/domain/dates';
import { progress, type SlotKind, type SlotState } from '@/domain/slots';
import { RequestOptions } from './request-options';
import { ReviewPanel, type Version } from './review-panel';
import { ShareDialog } from './share-dialog';
import { KindIcon, Segments, State } from './slot-visuals';

export type DetailSlot = {
  id: string; label: string; hint: string; kind: SlotKind; state: SlotState;
  changeNote: string | null; current: { id: string; originalName: string; thumbnail: boolean } | null;
};
type Detail = { id: string; title: string; clientName: string; contactName: string; message: string; dueAt: Date | null; closed: boolean };
type Filter = 'ALL' | 'MISSING' | 'UPLOADED' | 'ACCEPTED' | 'NEEDS_CHANGES';

export function RequestDetail({ request, slots, versions, review, url, expiry, timeZone, logoFailed, activity }: {
  request: Detail; slots: DetailSlot[]; versions: Version[]; review?: string; url?: string;
  expiry: string; timeZone: string; logoFailed: boolean; activity: React.ReactNode;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const totals = progress(slots);
  const active = slots.find((slot) => slot.id === review);
  const shown = slots.filter((slot) => filter === 'ALL' || slot.state === filter);
  const reviewable = slots.filter((slot) => slot.current);
  const tabs: { key: Filter; label: string; count: number }[] = [
    { key: 'ALL', label: 'All files', count: totals.total },
    { key: 'MISSING', label: 'Missing', count: totals.MISSING },
    { key: 'UPLOADED', label: 'To review', count: totals.UPLOADED },
    { key: 'ACCEPTED', label: 'Accepted', count: totals.ACCEPTED },
  ];
  if (totals.NEEDS_CHANGES) tabs.push({ key: 'NEEDS_CHANGES', label: 'Needs changes', count: totals.NEEDS_CHANGES });

  function select(id?: string) {
    router.push(`/requests/${request.id}${id ? `?review=${id}` : ''}`, { scroll: false });
  }
  function navigate(direction: number) {
    if (!reviewable.length) return;
    const index = reviewable.findIndex(({ id }) => id === review);
    select(reviewable[(index + direction + reviewable.length) % reviewable.length].id);
  }

  return <div className={`detail-layout ${active ? 'has-review' : ''}`}>
    <article className="request-detail stack">
      <div className="page-heading detail-heading">
        <div><h1>{request.title}</h1>
          <p>{request.clientName}{request.dueAt ? ` · Due ${dateLabel(request.dueAt, 'UTC')}` : ''}{request.closed ? ' · Closed' : ''}</p>
          {request.message && <p className="request-message">{request.message}</p>}
        </div>
        <div className="button-row">
          {!request.closed && <ShareDialog requestId={request.id} url={url} expiration={expiry}/>}
          <RequestOptions id={request.id} title={request.title} closed={request.closed} accepted={totals.ACCEPTED}/>
        </div>
      </div>
      {logoFailed && <p className="notice error" role="alert">The request was saved. Open Edit request to choose a different logo.</p>}
      <section className="request-summary" aria-label="Request progress">
        <div className="summary-progress"><strong>{totals.received} of {totals.total} received</strong><Segments slots={slots}/></div>
        <div className="summary-counts">
          <span>{totals.MISSING} missing</span><span>{totals.UPLOADED} to review</span>
          <span>{totals.ACCEPTED} accepted</span><span>{totals.NEEDS_CHANGES} needs changes</span>
        </div>
        <span className="link-state"><LockKeyhole size={16}/>{expiry}</span>
      </section>
      <Tabs.Root value={filter} onValueChange={(value) => setFilter(value as Filter)}>
        <div className="detail-toolbar">
          <Tabs.List className="tabs" aria-label="Filter slots">{tabs.map(({ key, label, count }) =>
            <Tabs.Trigger key={key} value={key}>{label}<span>{count}</span></Tabs.Trigger>)}</Tabs.List>
          <ToggleGroup.Root type="single" className="view-switch" value={view} aria-label="Slot layout"
            onValueChange={(value) => { if (value === 'grid' || value === 'list') setView(value); }}>
            <ToggleGroup.Item value="grid" className="icon-button outlined" aria-label="Grid view"><Grid2X2 size={17}/></ToggleGroup.Item>
            <ToggleGroup.Item value="list" className="icon-button outlined" aria-label="List view"><List size={18}/></ToggleGroup.Item>
          </ToggleGroup.Root>
        </div>
        <Tabs.Content value={filter} tabIndex={0}>
          {shown.length ? <ul className={`slot-collection view-${view}`}>{shown.map((slot) => <li key={slot.id}
            className={`slot-card slot-${slot.state.toLowerCase()} ${slot.id === active?.id ? 'slot-selected' : ''}`}>
            <div className="slot-open">
              <span className="slot-preview">{slot.current?.thumbnail
                ? <Image src={`/api/thumbs/${slot.current.id}`} alt="" fill sizes="(max-width: 520px) 50vw, 20vw" unoptimized/>
                : <KindIcon kind={slot.kind} size={43}/>}</span>
              <span className="slot-copy"><button className="slot-title" type="button" onClick={() => select(slot.id)}
                aria-label={`Review ${slot.label}`} aria-describedby={`slot-details-${slot.id} slot-status-${slot.id}`}
                aria-current={slot.id === active?.id ? 'true' : undefined}>{slot.label}</button>
                <small id={`slot-details-${slot.id}`} title={slot.current?.originalName}>{slot.current?.originalName ?? slot.hint}</small>
              </span>
              <span id={`slot-status-${slot.id}`}><State state={slot.state}/></span>
            </div>
            <Menu.Root>
              <Menu.Trigger className="icon-button slot-menu" aria-label={`Options for ${slot.label}`}><MoreHorizontal size={17}/></Menu.Trigger>
              <Menu.Portal><Menu.Content className="menu" align="end" sideOffset={4}>
                <Menu.Item onSelect={() => select(slot.id)}><ArrowUpRight size={16}/> Open slot</Menu.Item>
                {slot.current && <Menu.Item asChild><a href={`/api/files/${slot.current.id}`}><Download size={16}/> Download file</a></Menu.Item>}
              </Menu.Content></Menu.Portal>
            </Menu.Root>
          </li>)}</ul> : <p className="empty-inline">No files in this state.</p>}
        </Tabs.Content>
      </Tabs.Root>
      {totals.ACCEPTED > 0 && <a className="button secondary" href={`/api/requests/${request.id}/accepted.zip`}><Download size={17}/> Download accepted files (ZIP)</a>}
      <details className="detail-activity"><summary>Request activity</summary>{activity}</details>
    </article>
    {active && <ReviewPanel key={active.id + (versions[0]?.id ?? '')} slot={active} versions={versions}
      close={() => select()} navigate={navigate} timeZone={timeZone} contact={request.contactName} closed={request.closed}/>}
  </div>;
}
