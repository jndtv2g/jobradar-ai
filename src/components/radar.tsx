import Link from 'next/link';
import type { ReactNode } from 'react';
import { blipPosition } from '@/lib/display';

const SWEEP_SECONDS = 7;
type Blip = { id: string; title: string; company: string; matchScore: number | null };

/** Each blip is one real match: nearer the center is a better score. It lights up as the sweep passes. */
export function Radar({ blips = [], children }: { blips?: Blip[]; children?: ReactNode }) {
  // The cards below list the same jobs, so screen readers and keyboards skip this picture.
  return <div className="radar" aria-hidden="true"><i /><i /><i /><span className="sweep" />
    {blips.map(blip => {
      const { x, y, turn } = blipPosition(blip.id, blip.matchScore ?? 0);
      return <Link key={blip.id} href={`/jobs/${blip.id}`} tabIndex={-1} prefetch={false} className={x > 50 ? 'blip right' : 'blip'} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${(turn - 1) * SWEEP_SECONDS}s` }}><span>{blip.matchScore}% {blip.title}<small>{blip.company}</small></span></Link>;
    })}{children}
  </div>;
}
