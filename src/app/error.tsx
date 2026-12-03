'use client';

export default function AppError({ reset }: { reset: () => void }) {
  return <main className="empty-page stack">
    <h1>Something went wrong</h1>
    <p className="muted">Try loading this page again.</p>
    <button className="button primary" onClick={reset}>Try again</button>
  </main>;
}