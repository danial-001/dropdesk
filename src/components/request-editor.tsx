'use client';

import { ArrowDown, ArrowLeft, ArrowUp, GripVertical, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { submitRequest } from '@/app/actions';
import { readableBrand } from '@/domain/colour';
import { MiB } from '@/domain/limits';
import { kindInfo, kinds, type SlotInput } from '@/domain/slots';
import { ActionForm } from './action-form';

type EditorSlot = SlotInput & { locked?: boolean };
type DraftSlot = EditorSlot & { key: string };
type Values = {
  title: string; clientName: string; contactName: string; message: string;
  brandColor: string; dueDate: string; slots: EditorSlot[];
};
type Template = { id: string; name: string; slots: SlotInput[] };

const blankSlot = (): EditorSlot => ({ label: '', hint: '', kind: 'LOGO', allowedTypes: ['SVG', 'PDF'], maxBytes: 10 * MiB, required: true });
const blankValues = { title: '', clientName: '', contactName: '', message: '', brandColor: '#0E5552', dueDate: '', slots: [blankSlot()] };

export function RequestEditor({ requestId = null, initial = blankValues, templates = [], templateId = '', hasLogo = false }: {
  requestId?: string | null; initial?: Values; templates?: Template[]; templateId?: string; hasLogo?: boolean;
}) {
  const preselected = templates.find(({ id }) => id === templateId);
  const [values, setValues] = useState(() => ({ ...initial }));
  const [slots, setSlots] = useState<DraftSlot[]>(() => (preselected?.slots ?? initial.slots).map((slot, index) => ({ ...slot, key: String(index) })));
  const [template, setTemplate] = useState(preselected?.id ?? '');
  const nextKey = useRef(slots.length);
  const brand = readableBrand(values.brandColor);
  function field(name: keyof Omit<Values, 'slots'>, value: string) {
    setValues((previous) => ({ ...previous, [name]: value }));
  }
  function update(index: number, change: Partial<EditorSlot>) {
    setSlots((previous) => previous.map((slot, i) => i === index ? { ...slot, ...change } : slot));
  }
  function reorder(from: number, to: number) {
    if (from < 0 || from >= slots.length || to < 0 || to >= slots.length || from === to) return;
    setSlots((previous) => {
      const next = [...previous];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  }
  function selectTemplate(id: string) {
    setTemplate(id);
    const selected = templates.find((entry) => entry.id === id);
    setSlots((selected?.slots ?? [blankSlot()]).map((slot) => ({ ...slot, key: String(nextKey.current++) })));
  }
  const payload = { ...values, slots: slots.map((slot) => ({
    id: slot.id, label: slot.label, hint: slot.hint, kind: slot.kind,
    allowedTypes: slot.allowedTypes, maxBytes: slot.maxBytes, required: slot.required,
  })) };
  return <div className="page-content editor">
    <Link href={requestId ? `/requests/${requestId}` : '/requests'} className="back-link"><ArrowLeft size={17}/> {requestId ? 'Back to request' : 'All requests'}</Link>
    <h1>{requestId ? 'Edit request' : 'New request'}</h1>
    <ActionForm className="stack" action={submitRequest.bind(null, requestId)} button={requestId ? 'Save changes' : 'Create request'}>
      <input type="hidden" name="request" value={JSON.stringify(payload)}/>
      <section className="surface section fields stack">
        <h2>Request details</h2>
        {!requestId && <label>Start from a brand kit<select value={template} onChange={(event) => selectTemplate(event.target.value)}>
          <option value="">Blank request</option>{templates.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select></label>}
        <label>Request title<input value={values.title} onChange={(event) => field('title', event.target.value)} placeholder="Brand kit for your client" maxLength={120} required/></label>
        <div className="form-grid">
          <label>Client name<input value={values.clientName} onChange={(event) => field('clientName', event.target.value)} maxLength={80} required/></label>
          <label>Contact name<input value={values.contactName} onChange={(event) => field('contactName', event.target.value)} maxLength={80} required/></label>
        </div>
        <label>Due date<input type="date" value={values.dueDate} onChange={(event) => field('dueDate', event.target.value)}/></label>
        <label>Message to your client<textarea value={values.message} onChange={(event) => field('message', event.target.value)} rows={3} maxLength={1600}/></label>
      </section>
      <section className="surface section fields stack">
        <h2>Client brand</h2>
        <div className="form-grid">
          <label>Brand colour<div className="color-field"><input type="color" value={values.brandColor} onChange={(event) => field('brandColor', event.target.value.toUpperCase())}/><span>{values.brandColor}</span></div></label>
          <label>Client logo<input type="file" name="logo" accept=".png,.jpg,.jpeg,.webp,.svg"/><small>PNG, JPEG, WebP or SVG up to 2 MB.</small></label>
        </div>
        {hasLogo && <label className="check-label"><input type="checkbox" name="removeLogo"/> Remove existing logo</label>}
        <div className="color-preview" style={{ backgroundColor: brand.background, color: brand.foreground }}>{values.clientName || 'Client name'}</div>
        {brand.darkened && <p className="muted">We’ll use a slightly darker colour so text stays readable.</p>}
      </section>
      <section className="surface section stack">
        <div className="page-heading"><h2>File slots</h2><button type="button" className="button secondary" disabled={slots.length >= 30}
          onClick={() => setSlots((previous) => [...previous, { ...blankSlot(), key: String(nextKey.current++) }])}><Plus size={17}/> Add slot</button></div>
        <ol className="slot-edit-list">{slots.map((slot, index) => <li key={slot.key}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const value = event.dataTransfer.getData('text/dropdesk-slot');
            if (value) reorder(Number(value), index);
          }}>
          <div className="slot-edit-top">
            <span className="drag-handle" draggable aria-hidden="true" onDragStart={(event) => event.dataTransfer.setData('text/dropdesk-slot', String(index))}><GripVertical size={20}/></span>
            <strong>{slot.label || `Slot ${index + 1}`}</strong>
            <div className="slot-edit-buttons">
              <button type="button" className="icon-button" aria-label={`Move slot ${index + 1} up`} disabled={index === 0} onClick={() => reorder(index, index - 1)}><ArrowUp size={17}/></button>
              <button type="button" className="icon-button" aria-label={`Move slot ${index + 1} down`} disabled={index === slots.length - 1} onClick={() => reorder(index, index + 1)}><ArrowDown size={17}/></button>
              <button type="button" className="icon-button" aria-label={`Remove slot ${index + 1}`} disabled={slot.locked || slots.length === 1}
                onClick={() => setSlots((previous) => previous.filter(({ key }) => key !== slot.key))}><Trash2 size={17}/></button>
            </div>
          </div>
          <div className="fields form-grid">
            <label>Slot label<input value={slot.label} onChange={(event) => update(index, { label: event.target.value })} required maxLength={80}/></label>
            <label>Hint<input value={slot.hint} onChange={(event) => update(index, { hint: event.target.value })} maxLength={240}/></label>
            <label>File kind<select value={slot.kind} disabled={slot.locked} onChange={(event) => {
              const kind = event.target.value as SlotInput['kind'];
              update(index, { kind, allowedTypes: [...kindInfo[kind].types], maxBytes: kindInfo[kind].limit });
            }}>{kinds.map((kind) => <option key={kind} value={kind}>{kindInfo[kind].label}</option>)}</select></label>
            <label>Size limit (MB)<input type="number" value={slot.maxBytes / MiB || ''} min={0.1} max={50} step="any" disabled={slot.locked} required
              onChange={(event) => update(index, { maxBytes: Math.round(Number(event.target.value) * MiB) })}/></label>
          </div>
          <fieldset className="types" disabled={slot.locked}>
            <legend>Allowed file types</legend>
            {kindInfo[slot.kind].types.map((type) => <label key={type} className="check-label">
              <input type="checkbox" checked={slot.allowedTypes.includes(type)} onChange={(event) => update(index, {
                allowedTypes: event.target.checked ? [...slot.allowedTypes, type] : slot.allowedTypes.filter((entry) => entry !== type),
              })}/>{type}</label>)}
          </fieldset>
          <label className="check-label"><input type="checkbox" checked={slot.required} onChange={(event) => update(index, { required: event.target.checked })}/> Required</label>
        </li>)}</ol>
      </section>
    </ActionForm>
  </div>;
}