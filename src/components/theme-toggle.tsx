'use client';
import { Icon } from './icons';

/** Both icons are rendered and CSS shows the right one, so nothing flickers while the page loads. */
export function ThemeToggle() {
  const change = () => {
    const dark = document.documentElement.classList.toggle('dark');
    try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch { /* Storage is blocked: the choice lasts until reload. */ }
  };
  // Fades between themes where the browser supports it.
  const toggle = () => { if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(change); else change(); };
  return <button type="button" className="theme-toggle" onClick={toggle} aria-label="Switch between light and dark mode" title="Switch between light and dark mode">
    <span className="when-dark"><Icon name="sun" /></span><span className="when-light"><Icon name="moon" /></span>
  </button>;
}
