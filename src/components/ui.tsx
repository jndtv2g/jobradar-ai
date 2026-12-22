import type { ReactNode } from 'react';
import { filledRings, initials } from '@/lib/display';
import { Icon } from './icons';
import type { IconName } from './icons';

export const PageTitle = ({ icon, children }: { icon: IconName; children: ReactNode }) => <header className="page-title"><span className="tile"><Icon name={icon} /></span><h1>{children}</h1></header>;
export const Logo = ({ company }: { company: string }) => <span className="logo" aria-hidden="true">{initials(company)}</span>;

export function Score({ score }: { score: number }) {
  const filled = filledRings(score);
  return <span className="score"><span>{score}%</span><span className="rings" aria-hidden="true">{[0, 1, 2, 3, 4].map(i => <i key={i} className={i < filled ? 'on' : undefined} />)}</span></span>;
}
