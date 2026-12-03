'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { Check, LockKeyhole, Upload, X } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { formatBytes } from '@/domain/limits';
import type { FileType, SlotKind, SlotState } from '@/domain/slots';
import { UploadError, uploadFile } from '@/lib/upload-client';
import { KindIcon, State } from './slot-visuals';
import { Wordmark } from './wordmark';

type ClientSlot = {
  id: string; label: string; hint: string; kind: SlotKind; state: SlotState; maxBytes: number;
  allowedTypes: FileType[]; required: boolean; changeNote: string | null; filename: string | null;
};
type UploadState = { file: File; phase: 'sending' | 'done' | 'error'; percent: number; message?: string };
const suffix: Partial<Record<FileType, string>> = { JPEG: '.jpeg,.jpg', HEIF: '.heif,.heic' };
const accepts = (slot: ClientSlot) => slot.allowedTypes.map((type) => suffix[type] ?? `.${type.toLowerCase()}`).join(',');

export function LinkClosed({ throttled = false }: { throttled?: boolean }) {
  return <main className="closed-page">
    <div className="surface empty-state">
      <Wordmark/>
      <span className="stat-icon"><LockKeyhole size={22}/></span>
      <h1>{throttled ? 'Please try again shortly' : 'This link is closed'}</h1>
      <p>{throttled ? 'There have been too many attempts to open this link.' : 'Ask the agency to send you a new upload link.'}</p>
    </div>
  </main>;
}

export function ClientPortal({ token, name, contact, message, logo, slots, colour, expiry, due }: {
  token: string; name: string; contact: string; message: string; logo: boolean; slots: ClientSlot[];
  colour: { background: string; foreground: string }; expiry: string; due: string | null;
}) {
  const router = useRouter();
  const [jobs, setJobs] = useState<Record<string, UploadState>>({});
  const controllers = useRef(new Map<string, AbortController>());
  const [closed, setClosed] = useState(false);
  const [bulk, setBulk] = useState<{ file: File; slotId: string }[] | null>(null);
  const remaining = slots.filter((slot) => slot.required && (slot.state === 'MISSING' || slot.state === 'NEEDS_CHANGES')).length;
  const eligible = slots.filter((slot) => slot.state !== 'ACCEPTED' && jobs[slot.id]?.phase !== 'sending');

  function queue(files: File[]) {
    if (!files.length) return;
    const used = new Set<string>();
    setBulk(files.slice(0, eligible.length).map((file) => {
      const free = eligible.filter((slot) => !used.has(slot.id));
      const extension = '.' + (file.name.split('.').at(-1) ?? '').toLowerCase();
      const selected = free.find((slot) => accepts(slot).split(',').includes(extension)) ?? free[0];
      used.add(selected.id);
      return { file, slotId: selected.id };
    }));
  }

  async function start(slot: ClientSlot, file: File) {
    if (controllers.current.has(slot.id)) return;
    const set = (state: Omit<UploadState, 'file'>) => setJobs((previous) => ({ ...previous, [slot.id]: { file, ...state } }));
    if (!file.size || file.size > slot.maxBytes) {
      set({ phase: 'error', percent: 0, message: `That file is ${formatBytes(file.size)}. This slot allows files up to ${formatBytes(slot.maxBytes)}.` });
      return;
    }
    const controller = new AbortController();
    controllers.current.set(slot.id, controller);
    set({ phase: 'sending', percent: 0 });
    try {
      await uploadFile(`/api/r/${token}/uploads`, slot.id, file, controller.signal, (percent) => set({ phase: 'sending', percent }));
      set({ phase: 'done', percent: 100 });
      router.refresh();
    } catch (error) {
      if (error instanceof UploadError && error.code === 'LINK_CLOSED') {
        setClosed(true);
        return;
      }
      const message = controller.signal.aborted ? 'Upload cancelled.' : error instanceof UploadError ? error.message : 'The upload was interrupted. Try again.';
      set({ phase: 'error', percent: 0, message });
    } finally {
      controllers.current.delete(slot.id);
    }
  }

  if (closed) return <LinkClosed/>;
  const style = { '--client-accent': colour.background, '--client-foreground': colour.foreground } as React.CSSProperties;
  const assigned = new Set(bulk?.map(({ slotId }) => slotId));
  const bulkId = 'bulk-files';

  return <main className="client-shell" style={style}>
    <article className="client-page">
      <header className="client-brand">
        {logo ? <Image src={`/api/r/${token}/logo`} alt="" width={64} height={48} unoptimized/> : <span className="client-monogram">{name[0]}</span>}
        <span>{name}</span>
      </header>
      <section className="client-content">
        <div className="page-heading client-heading">
          <div><h1>Upload your files</h1><p>Hi {contact}, {remaining ? `we need ${remaining} more ${remaining === 1 ? 'file' : 'files'}.` : 'we’ve received all the required files.'}</p></div>
          {eligible.length > 1 && <div>
            <button type="button" className="button client-button upload-picker" onClick={() => document.getElementById(bulkId)?.click()}><Upload size={17}/> Upload files</button>
            <input className="sr-only picker-input" id={bulkId} aria-label="Choose multiple files" tabIndex={-1} type="file" multiple onChange={(event) => {
              queue(Array.from(event.target.files ?? []));
              event.target.value = '';
            }}/>
          </div>}
        </div>
        {message && <p className="client-message">{message}</p>}
        {due && <p className="muted">Due {due}</p>}
        <ul className="client-slots" aria-label="Requested files">
          {slots.map((slot) => {
            const job = jobs[slot.id];
            const sending = job?.phase === 'sending';
            const id = `upload-${slot.id}`;
            return <li className={`client-slot ${slot.state === 'NEEDS_CHANGES' ? 'client-returned' : ''}`} key={slot.id}
              onDragOver={(event) => { if (slot.state !== 'ACCEPTED' && !sending) event.preventDefault(); }}
              onDrop={(event) => {
                event.preventDefault();
                if (slot.state === 'ACCEPTED' || sending) return;
                const dropped = Array.from(event.dataTransfer.files);
                if (dropped.length > 1) queue(dropped);
                else if (dropped[0]) void start(slot, dropped[0]);
              }}>
              <span className="client-kind"><KindIcon kind={slot.kind} size={28}/></span>
              <div className="client-slot-copy"><h2>{slot.label}{!slot.required && <small>Optional</small>}</h2>
                {slot.hint && <p>{slot.hint}</p>}
                {slot.filename && <span className="mono file-name">{slot.filename}</span>}
              </div>
              <div className="client-slot-actions">
                <State state={slot.state}/>
                {slot.state !== 'ACCEPTED' && !sending && <>
                  <button type="button" className="button client-button upload-picker" aria-label={(slot.filename ? "Replace " : "Upload ") + slot.label} onClick={() => document.getElementById(id)?.click()}>
                    <Upload size={16}/> {slot.filename ? 'Replace' : 'Upload'}
                  </button>
                  <input id={id} className="sr-only picker-input" aria-label={`Upload ${slot.label}`} tabIndex={-1} type="file" accept={accepts(slot)}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void start(slot, file);
                      event.target.value = '';
                    }}/>
                </>}
                {sending && <button className="button secondary" onClick={() => controllers.current.get(slot.id)?.abort()}>Cancel</button>}
              </div>
              {slot.changeNote && <p className="client-note">{slot.changeNote}</p>}
              <div className="upload-status" aria-live="polite">
                {sending && job && <><progress value={job.percent} max={100} aria-label={`Uploading ${slot.label}`}/><span>{Math.round(job.percent)}%</span></>}
                {job?.phase === 'error' && <div className="notice error"><span>{job.message}</span>
                  <button className="text-button" onClick={() => void start(slot, job.file)}>Retry upload</button></div>}
                {job?.phase === 'done' && <p className="upload-done"><Check size={16}/> Upload complete</p>}
              </div>
            </li>;
          })}
        </ul>
      </section>
      <footer className="client-footer"><p><LockKeyhole size={17}/> Secure link · files are stored privately · link open until {expiry}</p>
        <div><span>Powered by</span> <Wordmark/></div></footer>
    </article>
    <Dialog.Root open={bulk !== null} onOpenChange={(open) => { if (!open) setBulk(null); }}>
      <Dialog.Portal><Dialog.Overlay className="dialog-backdrop"/>
        <Dialog.Content className="dialog-card stack">
          <div className="dialog-heading"><Dialog.Title>Assign files to slots</Dialog.Title>
            <Dialog.Close className="icon-button" aria-label="Close file assignment"><X size={20}/></Dialog.Close></div>
          <Dialog.Description className="muted">Choose the slot for each file before uploading.</Dialog.Description>
          <div className="fields stack">{bulk?.map(({ file, slotId }, index) => <label key={index}>
            <span className="file-name">{file.name}</span><select value={slotId}
              onChange={(event) => setBulk((previous) => previous?.map((row, i) => i === index ? { ...row, slotId: event.target.value } : row) ?? null)}>
              {eligible.map((slot) => <option key={slot.id} value={slot.id}>{slot.label}</option>)}</select>
          </label>)}</div>
          <button className="button primary" disabled={!bulk?.length || assigned.size !== bulk.length} onClick={() => {
            for (const { file, slotId } of bulk ?? []) {
              const slot = eligible.find(({ id }) => id === slotId);
              if (slot) void start(slot, file);
            }
            setBulk(null);
          }}>Start uploads</button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </main>;
}