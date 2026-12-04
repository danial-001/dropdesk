import { Layers, Plus } from 'lucide-react';
import Link from 'next/link';
import { requireMember } from '@/server/http';
import { listTemplates } from '@/server/services/templates';

export const metadata = { title: 'Brand kits' };
export default async function BrandKits() {
  const templates = await listTemplates(await requireMember());
  return <div className="page-content stack">
    <div className="page-heading"><div><h1>Brand kits</h1><p>Start a request from a reusable file list.</p></div>
      <Link href="/requests/new" className="button primary"><Plus size={18}/> New request</Link></div>
    {!!templates.length && <ul className="kit-list">{templates.map((template) =>
      <li className="kit-row" key={template.id}>
        <span className="stat-icon"><Layers size={19} aria-hidden="true"/></span>
        <div>
          <h2>{template.name}</h2><p className="muted">{template.description}</p>
          <ul className="kit-slots" aria-label="Included file slots">
            {template.slots.slice(0, 4).map((slot, index) => <li key={index}>{slot.label}</li>)}
            {template.slots.length > 4 && <li>+{template.slots.length - 4} more</li>}
          </ul>
        </div>
        <Link className="button secondary" href={`/requests/new?template=${template.id}`} aria-label={`Use this kit: ${template.name}`}>Use this kit</Link>
      </li>
    )}</ul>}
    {!templates.length && <p className="empty-inline">Save a request’s slots as a brand kit to see it here.</p>}
  </div>;
}
