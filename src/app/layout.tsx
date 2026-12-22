import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { Nav } from '@/components/nav';
import './globals.css';

export const metadata: Metadata = { title: 'JobRadar AI', description: 'Personal job discovery', robots: { index: false, follow: false } };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><div className="shell">
    <aside className="sidebar"><Link href="/" className="brand"><Icon name="radar" size={24} />JobRadar</Link><Nav /></aside>
    <main className="panel">{children}</main>
  </div></body></html>;
}
