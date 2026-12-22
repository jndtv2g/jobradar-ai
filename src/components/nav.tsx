'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from './icons';
import type { IconName } from './icons';

const ITEMS: { href: string; label: string; icon: IconName }[] = [
  { href: '/', label: 'Jobs', icon: 'jobs' },
  { href: '/profile', label: 'Profile', icon: 'profile' },
  { href: '/sources', label: 'Sources', icon: 'sources' },
  { href: '/scans', label: 'Scans', icon: 'scans' }
];

export function Nav() {
  const path = usePathname();
  return <nav aria-label="Main">{ITEMS.map(({ href, label, icon }) => {
    const active = href === '/' ? path === '/' || path.startsWith('/jobs') : path.startsWith(href);
    return <Link key={href} href={href} className="nav-item" aria-current={active ? 'page' : undefined}><Icon name={icon} />{label}</Link>;
  })}</nav>;
}
