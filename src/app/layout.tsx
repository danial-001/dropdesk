import type { Metadata } from 'next';
import { Bricolage_Grotesque, Figtree, JetBrains_Mono } from 'next/font/google';
import { env } from '@/lib/env';
import './globals.css';

export const dynamic = 'force-dynamic';

const display = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-display' });
const body = Figtree({ subsets: ['latin'], variable: '--font-body' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono-ui' });

export const metadata: Metadata = {
  metadataBase: new URL(env.APP_URL),
  title: { default: 'DropDesk', template: '%s · DropDesk' },
  description: 'Collect and review every file a creative project needs through one private link.',
  icons: { icon: ['/brand/favicon.ico', '/brand/mark-on-tile.svg'], apple: '/brand/apple-touch-icon.png' },
  openGraph: { images: ['/brand/open-graph.png'] },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
