'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { ArrowUpRight, Copy, LockKeyhole, X } from 'lucide-react';
import { useRef, useState, useTransition } from 'react';
import { updateLink } from '@/app/actions';

export function ShareDialog({ requestId, url, expiration }: { requestId: string; url?: string; expiration: string }) {
  const [days, setDays] = useState(7);
  const [status, setStatus] = useState<{ message: string; error?: boolean } | null>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  function act(mode: 'create' | 'extend' | 'revoke') {
    start(async () => {
      const result = await updateLink(requestId, { mode, days });
      setStatus(result.ok ? { message: mode === 'revoke' ? 'Link revoked.' : mode === 'extend' ? 'Expiry updated.' : 'Private link ready.' }
        : { message: result.message, error: true });
    });
  }
  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setStatus({ message: 'Link copied.' });
    } catch {
      input.current?.focus();
      input.current?.select();
      setStatus({ message: 'Link selected. Copy it with your keyboard.' });
    }
  }

  return <Dialog.Root onOpenChange={(open) => { if (open) setStatus(null); }}>
    <Dialog.Trigger className="button primary share-trigger">Share request <ArrowUpRight size={17}/></Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="dialog-backdrop"/>
      <Dialog.Content className="dialog-card stack">
        <div className="dialog-heading"><Dialog.Title>Share request</Dialog.Title><Dialog.Close className="icon-button" aria-label="Close share dialog"><X size={20}/></Dialog.Close></div>
        <Dialog.Description className="muted">Copy a private link and send it to your client. They can upload without an account.</Dialog.Description>
        {url && <>
          <div className="copy-row"><label className="sr-only" htmlFor="private-link">Private link</label><input className="mono" id="private-link" ref={input} value={url} readOnly/>
            <button className="button secondary" onClick={copy}><Copy size={16}/> Copy link</button></div>
          <p className="link-state"><LockKeyhole size={16}/> {expiration}</p>
        </>}
        <label className="fields">Link expiry in days<input className="expiry-input" aria-label="Link expiry in days" type="number" min={1} max={30}
          value={days || ''} onChange={(event) => setDays(Number(event.target.value))}/></label>
        <div className="button-row">
          {url ? <>
            <button disabled={pending || days < 1 || days > 30} className="button primary" onClick={() => act('extend')}>Extend expiry</button>
            <button disabled={pending || days < 1 || days > 30} className="button secondary" onClick={() => act('create')}>Regenerate link</button>
            <button disabled={pending} className="button danger-soft" onClick={() => act('revoke')}>Revoke link</button>
          </> : <button disabled={pending || days < 1 || days > 30} className="button primary" onClick={() => act('create')}>Create private link</button>}
        </div>
        {status && <p role={status.error ? 'alert' : 'status'} className={status.error ? 'notice error' : 'notice success'}>{status.message}</p>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}