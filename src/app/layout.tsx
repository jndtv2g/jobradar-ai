import type { Metadata, Viewport } from 'next';
import { Geist } from 'next/font/google';
import { OfflineSupport } from '@/components/offline-support';
import './globals.css';

const geist = Geist({ subsets: ['latin'], variable: '--font' });
export const viewport: Viewport = { viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f4f6fb' }, { media: '(prefers-color-scheme: dark)', color: '#0b1120' }] };
export const metadata: Metadata = { title: 'JobRadar AI', description: 'Personal job discovery', robots: { index: false, follow: false }, appleWebApp: { capable: true, title: 'JobRadar', statusBarStyle: 'default' } };

/** Runs before anything is drawn, so the page never flashes the wrong theme. Follows the device until you choose. */
const APPLY_THEME = `(function(){var t;try{t=localStorage.getItem('theme')}catch(e){}if(t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')})()`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={geist.variable} suppressHydrationWarning><body><script dangerouslySetInnerHTML={{ __html: APPLY_THEME }} />{children}<OfflineSupport /></body></html>;
}
