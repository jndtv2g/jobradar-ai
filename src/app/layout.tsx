import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'JobRadar AI', description: 'Personal job discovery', robots: { index: false, follow: false } };

/** Runs before anything is drawn, so the page never flashes the wrong theme. Follows the device until you choose. */
const APPLY_THEME = `(function(){var t;try{t=localStorage.getItem('theme')}catch(e){}if(t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')})()`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><body><script dangerouslySetInnerHTML={{ __html: APPLY_THEME }} />{children}</body></html>;
}
