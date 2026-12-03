import { Archive, CheckCircle2, FileText, Image as Picture, RefreshCw, SquareDashed, Type, Upload, VectorSquare } from 'lucide-react';
import { progress, type SlotKind, type SlotState } from '@/domain/slots';

const states = {
  MISSING: { label: 'Missing', icon: SquareDashed },
  UPLOADED: { label: 'Uploaded', icon: Upload },
  ACCEPTED: { label: 'Accepted', icon: CheckCircle2 },
  NEEDS_CHANGES: { label: 'Needs changes', icon: RefreshCw },
};
const kinds = { LOGO: VectorSquare, IMAGE: Picture, DOCUMENT: FileText, FONT: Type, ARCHIVE: Archive };

export function State({ state }: { state: SlotState }) {
  const { label, icon: Icon } = states[state];
  return <span className={`slot-state state-${state.toLowerCase()}`}><Icon size={17} strokeWidth={2} aria-hidden="true"/>{label}</span>;
}

export function KindIcon({ kind, size = 32 }: { kind: SlotKind; size?: number }) {
  const Icon = kinds[kind];
  return <Icon size={size} strokeWidth={1.65} aria-hidden="true"/>;
}

export function Segments({ slots, compact = false }: { slots: readonly { state: SlotState }[]; compact?: boolean }) {
  const { ACCEPTED, UPLOADED, NEEDS_CHANGES, MISSING, received, total } = progress(slots);
  const parts: SlotState[] = [
    ...Array<SlotState>(ACCEPTED).fill('ACCEPTED'), ...Array<SlotState>(UPLOADED).fill('UPLOADED'),
    ...Array<SlotState>(NEEDS_CHANGES).fill('NEEDS_CHANGES'), ...Array<SlotState>(MISSING).fill('MISSING'),
  ];
  return <div className={`segments ${compact ? 'segments-compact' : ''}`} role="img" aria-label={`${received} of ${total} received`}>
    {parts.map((state, index) => <span key={index} className={`segment segment-${state.toLowerCase()}`}/>)}
  </div>;
}