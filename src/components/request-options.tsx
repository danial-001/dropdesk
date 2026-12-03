'use client';

import * as Dialog from '@radix-ui/react-dialog';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { Archive, Download, Layers, MoreHorizontal, Pencil, RotateCcw, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { changeStatus, submitTemplate } from '@/app/actions';
import { ActionForm } from './action-form';

export function RequestOptions({ id, title, closed, accepted }: { id: string; title: string; closed: boolean; accepted: number }) {
  const [dialog, setDialog] = useState<'template' | 'status' | null>(null);
  return <>
    <Menu.Root>
      <Menu.Trigger className="icon-button outlined" aria-label="Request options"><MoreHorizontal size={21}/></Menu.Trigger>
      <Menu.Portal><Menu.Content className="menu" align="end" sideOffset={6}>
        {!closed && <Menu.Item asChild><Link href={`/requests/${id}/edit`}><Pencil size={17}/> Edit request</Link></Menu.Item>}
        {accepted > 0 && <Menu.Item asChild><a href={`/api/requests/${id}/accepted.zip`}><Download size={17}/> Download accepted files (ZIP)</a></Menu.Item>}
        <Menu.Item onSelect={() => setDialog('template')}><Layers size={17}/> Save as brand kit</Menu.Item>
        <Menu.Item onSelect={() => setDialog('status')}>{closed ? <RotateCcw size={17}/> : <Archive size={17}/>} {closed ? 'Reopen request' : 'Close request'}</Menu.Item>
      </Menu.Content></Menu.Portal>
    </Menu.Root>
    <Dialog.Root open={dialog !== null} onOpenChange={(open) => { if (!open) setDialog(null); }}>
      <Dialog.Portal><Dialog.Overlay className="dialog-backdrop"/>
        <Dialog.Content className="dialog-card stack">
          <div className="dialog-heading"><Dialog.Title>{dialog === 'template' ? 'Save as brand kit' : closed ? 'Reopen request' : 'Close request'}</Dialog.Title>
            <Dialog.Close aria-label="Close dialog" className="icon-button"><X size={20}/></Dialog.Close></div>
          <Dialog.Description className="muted">{dialog === 'template'
            ? 'Save these slots to use for your next request.'
            : closed ? 'You can share a new private link once the request is open.' : 'Closing the request revokes its client link.'}</Dialog.Description>
          {dialog === 'template'
            ? <ActionForm className="fields stack" button="Save brand kit" action={submitTemplate.bind(null, id)}><label>Kit name<input name="name" defaultValue={title} maxLength={80} required/></label></ActionForm>
            : <ActionForm className="stack" button={closed ? 'Reopen request' : 'Close request'} action={async () => { const result = await changeStatus(id, closed ? 'OPEN' : 'CLOSED'); if (result.ok) setDialog(null); return result; }}/>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </>;
}