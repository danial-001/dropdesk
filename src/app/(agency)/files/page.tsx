import { Download, FileSearch, Search } from 'lucide-react';
import Link from 'next/link';
import { State } from '@/components/slot-visuals';
import { formatBytes } from '@/domain/limits';
import { fileTypeLabel, kindInfo, kinds, slotStates, type SlotKind, type SlotState } from '@/domain/slots';
import { requireMember } from '@/server/http';
import { listFiles } from '@/server/services/files';

export const metadata = { title: 'Files' };
const stateLabels = { MISSING: 'Missing', UPLOADED: 'To review', ACCEPTED: 'Accepted', NEEDS_CHANGES: 'Needs changes' };

export default async function Files({ searchParams }: { searchParams: Promise<{ q?: string; kind?: string; state?: string }> }) {
  const actor = await requireMember();
  const query = await searchParams;
  const search = typeof query.q === 'string' ? query.q.slice(0,120) : '';
  const kind = kinds.find((value) => value === query.kind) as SlotKind | undefined;
  const state = slotStates.find((value) => value === query.state) as SlotState | undefined;
  const files = await listFiles(actor, { search, kind, state });
  return <div className="page-content stack">
    <div className="page-heading"><div><h1>Files</h1><p>Find uploads across your requests.</p></div></div>
    <form action="/files" className="file-filters fields" role="search">
      <label>Search<input name="q" defaultValue={search} placeholder="File, slot or client…" maxLength={120}/></label>
      <label>State<select name="state" defaultValue={state ?? ''}><option value="">All states</option>
        {slotStates.filter((value) => value !== 'MISSING').map((value) => <option key={value} value={value}>{stateLabels[value]}</option>)}
      </select></label>
      <label>Kind<select name="kind" defaultValue={kind ?? ''}><option value="">All kinds</option>
        {kinds.map((value) => <option key={value} value={value}>{kindInfo[value].label}</option>)}
      </select></label>
      <button className="button secondary"><Search size={17}/> Search</button>
    </form>
    {files.length ? <ul className="request-list">{files.map((file) => file.currentVersion && <li className="surface file-row" key={file.id}>
      <div><Link href={`/requests/${file.requestId}?review=${file.id}`}><strong>{file.currentVersion.originalName}</strong></Link>
        <p>{file.label} · {file.request.clientName}</p></div>
      <span className="file-metadata">{fileTypeLabel(file.currentVersion.detectedType)} · {formatBytes(file.currentVersion.bytes)}</span>
      <State state={file.state}/>
      <a href={`/api/files/${file.currentVersion.id}`} className="icon-button" aria-label={`Download ${file.currentVersion.originalName}`}><Download size={19}/></a>
    </li>)}</ul> : <section className="surface empty-state"><FileSearch size={30}/><h2>No files found</h2><p>Files appear here after they’re uploaded to a request.</p></section>}
  </div>;
}
