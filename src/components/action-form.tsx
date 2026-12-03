'use client';

import { useActionState } from 'react';
import type { FormState } from '@/domain/messages';

export function ActionForm({ action, button, children, className, variant = 'primary' }: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  button: string;
  children?: React.ReactNode;
  className?: string;
  variant?: string;
}) {
  const [state, submit, pending] = useActionState(action, {});
  return <form action={submit} className={className}>
    {children}
    <button className={`button ${variant}`} disabled={pending}>{pending ? 'Working…' : button}</button>
    {state.message && <p className={state.ok ? 'notice success' : 'notice error'} role={state.ok ? 'status' : 'alert'}>{state.message}</p>}
  </form>;
}