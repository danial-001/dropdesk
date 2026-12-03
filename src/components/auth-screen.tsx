import Link from 'next/link';
import { authenticate } from '@/app/actions';
import { ActionForm } from './action-form';
import { Wordmark } from './wordmark';

export function AuthScreen({ mode }: { mode: 'login' | 'signup' }) {
  const signup = mode === 'signup';
  return <main className="auth-layout">
    <section className="auth-brand" aria-label="DropDesk">
      <Wordmark light />
      <div className="auth-tagline">
        <p className="brand-heading">Every file.<br/>One clear<br/>place.</p>
        <p>A calmer handoff for creative teams.</p>
        <span className="lime-rule"/>
        <p>Collect / Review / Deliver</p>
      </div>
    </section>
    <section className="auth-main">
      <div className="auth-card">
        <h1>{signup ? 'Create your workspace' : 'Sign in'}</h1>
        <p className="muted">{signup ? 'Set up DropDesk for your agency.' : 'Open your agency workspace.'}</p>
        <ActionForm className="stack fields" action={authenticate.bind(null, mode)} button={signup ? 'Create account' : 'Sign in'}>
          {signup && <>
            <label>Full name<input name="name" maxLength={80} autoComplete="name" required /></label>
            <label>Workspace name<input name="workspace" maxLength={80} autoComplete="organization" required /></label>
          </>}
          <label>Email<input type="email" name="email" autoComplete="email" maxLength={254} required /></label>
          <label>Password<input type="password" name="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 12 : undefined} maxLength={128} required aria-describedby={signup ? 'password-hint' : undefined} />{signup && <small id="password-hint">Use at least 12 characters.</small>}</label>
        </ActionForm>
        <p className="auth-switch">{signup ? 'Already have an account?' : 'New to DropDesk?'}{' '}
          <Link href={signup ? '/login' : '/signup'}>{signup ? 'Sign in' : 'Create account'}</Link>
        </p>
      </div>
    </section>
  </main>;
}