'use client';

import * as Dialog from '@radix-ui/react-dialog';
import * as Toast from '@radix-ui/react-toast';
import * as Tooltip from '@radix-ui/react-tooltip';
import { Check, CircleHelp, Download, Maximize2, MessageSquare, RefreshCw, X } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { submitReview } from '@/app/actions';
import { dateLabel } from '@/domain/dates';
import { formatBytes } from '@/domain/limits';
import { fileTypeLabel } from '@/domain/slots';
import type { FileType, SlotKind, SlotState } from '@/domain/slots';
import { KindIcon, State } from './slot-visuals';

export type Version = { id: string; number: number; originalName: string; bytes: number; detectedType: FileType; width: number | null; height: number | null; thumbnail: boolean; createdAt: Date };
type Slot = { id: string; label: string; state: SlotState; kind: SlotKind; changeNote: string | null };
const query = '(max-width: 1279px)';
function subscribe(listener: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}
const isNarrow = () => window.matchMedia(query).matches;

export function ReviewPanel({ slot, versions, close, navigate, timeZone, contact, closed }: {
  slot: Slot; versions: Version[]; close: () => void; navigate: (step: number) => void;
  timeZone: string; contact: string; closed: boolean;
}) {
  const router = useRouter();
  const narrow = useSyncExternalStore(subscribe, isNarrow, () => false);
  const [index, setIndex] = useState(0);
  const [note, setNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [result, setResult] = useState<{ message: string; newest?: number } | null>(null);
  const [pending, start] = useTransition();
  const title = useRef<HTMLHeadingElement>(null);
  const noteField = useRef<HTMLTextAreaElement>(null);
  const version = versions[index] ?? versions[0];
  const canReview = slot.state === 'UPLOADED' && !closed && index === 0;
  const previewRatio = version?.width && version.height
    ? Math.min(1.8, Math.max(.75, version.width / version.height)) : 4 / 3;

  function decide(action: 'accept' | 'requestChanges') {
    if (!canReview || pending || !version) return;
    if (action === 'requestChanges' && !noteOpen) {
      setNoteOpen(true);
      return;
    }
    if (action === 'requestChanges' && !note.trim()) {
      noteField.current?.focus();
      return;
    }
    start(async () => {
      const reply = await submitReview({ action, note, slotId: slot.id, versionId: version.id });
      if (!reply.ok) {
        setResult({
          newest: reply.newest,
          message: reply.newest ? `${contact} replaced this file. Review version ${reply.newest} before accepting.` : reply.message,
        });
        return;
      }
      setResult(null);
      setNoteOpen(false);
      setNote('');
      setNotice(action === 'accept' ? 'File accepted.' : 'Change request sent.');
      router.refresh();
    });
  }

  useEffect(() => { title.current?.focus({ preventScroll: true }); }, [slot.id, narrow]);
  useEffect(() => { if (noteOpen) noteField.current?.focus(); }, [noteOpen]);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.altKey || event.metaKey || event.ctrlKey || help || previewOpen || event.defaultPrevented) return;
      if (event.key === 'Escape' && !narrow) { close(); return; }
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('[role=dialog]:not(.review-sheet)')) return;
      if (target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable)) return;
      if (event.key === '?') { setHelp(true); return; }
      if (event.key.toLowerCase() === 'j') navigate(1);
      if (event.key.toLowerCase() === 'k') navigate(-1);
      if (event.key.toLowerCase() === 'a') decide('accept');
      if (event.key.toLowerCase() === 'c') decide('requestChanges');
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  });

  const heading = narrow
    ? <Dialog.Title tabIndex={-1} ref={title}>{slot.label}</Dialog.Title>
    : <h2 tabIndex={-1} ref={title}>{slot.label}</h2>;
  const contents = <>
    <div className="review-top">
      <Tooltip.Provider>
        <Tooltip.Root>
          <Tooltip.Trigger asChild><button className="icon-button" aria-label="Review keyboard shortcuts" onClick={() => setHelp(true)}><CircleHelp size={19}/></button></Tooltip.Trigger>
          <Tooltip.Portal><Tooltip.Content className="tooltip" sideOffset={5}>Keyboard shortcuts</Tooltip.Content></Tooltip.Portal>
        </Tooltip.Root>
      </Tooltip.Provider>
      <button className="icon-button" aria-label="Close review" onClick={close}><X size={21}/></button>
    </div>
    {heading}
    {version ? <>
      <p className="mono file-name">{version.originalName}</p>
      {version.thumbnail ? <div className="review-preview" style={{ aspectRatio: previewRatio }}>
        <Image src={`/api/thumbs/${version.id}`} alt={`Preview of ${slot.label}`} fill sizes="(max-width: 430px) 90vw, 390px" unoptimized/>
      </div> : <div className="review-preview-fallback">
        <KindIcon kind={slot.kind} size={36}/><span>Preview unavailable</span>
      </div>}
      <div className="review-meta"><span>{fileTypeLabel(version.detectedType)} · {formatBytes(version.bytes)}{version.width && version.height ? ` · ${version.width} × ${version.height}` : ''}</span>
        <div className="review-meta-actions">
          {version.thumbnail && <Dialog.Root open={previewOpen} onOpenChange={setPreviewOpen}>
            <Dialog.Trigger asChild>
              <button className="icon-button" type="button" aria-label={`Enlarge preview of ${slot.label}`} title="Enlarge preview"><Maximize2 size={17}/></button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="dialog-backdrop preview-overlay"/>
              <Dialog.Content className="dialog-card preview-dialog stack" aria-describedby={undefined}>
                <div className="dialog-heading">
                  <Dialog.Title>File preview</Dialog.Title>
                  <Dialog.Close className="icon-button" aria-label="Close file preview"><X size={20}/></Dialog.Close>
                </div>
                <p className="mono file-name">{version.originalName}</p>
                <div className="preview-expanded">
                  <Image src={`/api/thumbs/${version.id}`} alt={`Preview of ${slot.label}`} fill sizes="(max-width: 896px) 95vw, 896px" unoptimized/>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>}
          <a className="icon-button" href={`/api/files/${version.id}`} aria-label="Download this version"><Download size={18}/></a>
        </div>
      </div>
      <State state={slot.state}/>
      {slot.changeNote && <div className="review-note"><MessageSquare size={17}/><p>{slot.changeNote}</p></div>}
      {result && <div className="notice error stack" role="alert"><p>{result.message}</p>{result.newest &&
        <button className="button secondary" onClick={() => { setResult(null); setIndex(0); router.refresh(); }}>Show version {result.newest}</button>}</div>}
      {canReview && <div className="review-actions">
        {noteOpen && <label className="fields">What should change?<textarea ref={noteField} value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={1600}/></label>}
        <button className="button secondary" disabled={pending || (noteOpen && !note.trim())} onClick={() => decide('requestChanges')}><RefreshCw size={17}/> {noteOpen ? 'Send change request' : 'Request changes'}</button>
        <button className="button lime" disabled={pending} onClick={() => decide('accept')}><Check size={18}/> Accept file</button>
      </div>}
      <section className="version-list"><h3>Versions</h3>
        {versions.map((item, i) => <button key={item.id} onClick={() => setIndex(i)} aria-pressed={index === i}>
          <span>{`Version ${item.number}`}{i === 0 && <small>Current</small>}</span><time dateTime={item.createdAt.toISOString()}>{dateLabel(item.createdAt, timeZone)}</time>
        </button>)}
      </section>
    </> : <p className="empty-inline">This slot is waiting for its first file.</p>}
  </>;

  return <Toast.Provider swipeDirection="right">
    {narrow ? <Dialog.Root open onOpenChange={(open) => { if (!open) close(); }}>
      <Dialog.Portal><Dialog.Overlay className="dialog-backdrop"/>
        <Dialog.Content className="review-panel review-sheet" aria-describedby={undefined} onOpenAutoFocus={(event) => event.preventDefault()}>{contents}</Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root> : <aside className="review-panel" aria-label="File review">{contents}</aside>}
    <Dialog.Root open={help} onOpenChange={setHelp}><Dialog.Portal>
      <Dialog.Overlay className="dialog-backdrop"/><Dialog.Content className="dialog-card stack">
        <div className="dialog-heading"><Dialog.Title>Review keyboard shortcuts</Dialog.Title><Dialog.Close className="icon-button" aria-label="Close shortcuts"><X size={20}/></Dialog.Close></div>
        <Dialog.Description className="muted">Use these keys while reviewing a file.</Dialog.Description>
        <dl className="shortcut-list"><dt><kbd>A</kbd></dt><dd>Accept file</dd><dt><kbd>C</kbd></dt><dd>Request changes</dd><dt><kbd>J</kbd> / <kbd>K</kbd></dt><dd>Next or previous file</dd><dt><kbd>Esc</kbd></dt><dd>Close review</dd></dl>
      </Dialog.Content></Dialog.Portal></Dialog.Root>
    <Toast.Root open={notice !== ''} onOpenChange={(open) => { if (!open) setNotice(''); }} className="toast">
      <Toast.Title>{notice}</Toast.Title><Toast.Close className="icon-button" aria-label="Dismiss message"><X size={17}/></Toast.Close>
    </Toast.Root>
    <Toast.Viewport className="toast-viewport" />
  </Toast.Provider>;
}
