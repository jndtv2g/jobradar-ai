import type { ReactNode } from 'react';
import { hashOf, initials } from '@/lib/display';
import { comparePay, listedPay, PAY_STATUS, pesoPay } from '@/lib/pay';
import type { Rates, Target } from '@/lib/pay';
import type { Pay } from '@/lib/types';
import { Icon } from './icons';
import type { IconName } from './icons';

export const PageTitle = ({ children, note }: { children: ReactNode; note?: ReactNode }) => <header className="page-title"><h1>{children}</h1>{note && <p className="muted">{note}</p>}</header>;

/** Initials on a color that is always the same for a company. */
export const Logo = ({ company }: { company: string }) => <span className="logo" style={{ '--hue': hashOf(company) % 360 } as React.CSSProperties} aria-hidden="true">{initials(company)}</span>;

export const Pill = ({ icon, tone, title, children }: { icon: IconName; tone?: string; title?: string; children: ReactNode }) => <span className={`pill ${tone ?? ''}`} title={title}><Icon name={icon} size={14} />{children}</span>;

const RADIUS = 21, AROUND = 2 * Math.PI * RADIUS;
export function ScoreRing({ score }: { score: number }) {
  return <span className={`ring ${score >= 85 ? 'high' : score >= 70 ? 'mid' : 'low'}`} role="img" aria-label={`Match score ${score} out of 100`}>
    <svg viewBox="0 0 50 50" aria-hidden="true"><circle cx="25" cy="25" r={RADIUS} /><circle className="fill" cx="25" cy="25" r={RADIUS} strokeDasharray={AROUND} style={{ '--from': AROUND, strokeDashoffset: AROUND * (1 - score / 100) } as React.CSSProperties} /></svg><b>{score}</b>
  </span>;
}

/** Pay in words, plus a bar placing it against the target when it can be compared. */
export function PayBlock({ pay, rates, target }: { pay: Pay | null; rates: Rates | null; target: Target }) {
  const compared = comparePay(pay, rates, target), status = PAY_STATUS[compared.status];
  if (!pay) return <div className="pay none"><Icon name="wallet" size={14} />Pay not stated</div>;
  const end = target.maxSalaryPhpMonthly * 2, at = (value: number) => Math.min(100, (value / end) * 100), pesos = pesoPay(pay, compared);
  return <div className="pay">
    <div className="pay-line"><strong>{listedPay(pay)}</strong><span className={status.tone}>{status.label}</span></div>
    {pesos && <p className="muted">{pesos}</p>}
    {compared.status === 'UNCLEAR' && <p className="muted">{compared.note}</p>}
    {compared.monthly && <div className="pay-bar" aria-hidden="true" title={`Shaded: your target, ₱${target.minSalaryPhpMonthly / 1000}K to ₱${target.maxSalaryPhpMonthly / 1000}K a month`}>
      <i style={{ left: `${at(target.minSalaryPhpMonthly)}%`, width: `${at(target.maxSalaryPhpMonthly) - at(target.minSalaryPhpMonthly)}%` }} />
      <b className={status.tone} style={{ left: `${Math.min(97, at(compared.monthly.min))}%`, width: `${Math.max(3, at(compared.monthly.max) - at(compared.monthly.min))}%` }} />
    </div>}
  </div>;
}
