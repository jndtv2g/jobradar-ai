import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'JobRadar AI', description: 'Personal job discovery', robots: { index: false, follow: false } };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
