import Link from 'next/link';
import { Wordmark } from '@/components/wordmark';

export default function MissingPage() {
  return <main className="empty-page stack">
    <Wordmark />
    <h1>We couldn’t find that page</h1>
    <p className="muted">Check the address or head back to your workspace.</p>
    <Link className="button primary" href="/">Go to DropDesk</Link>
  </main>;
}