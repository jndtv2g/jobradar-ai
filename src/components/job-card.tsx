import Link from 'next/link';
import type { ApplicationStatus } from '@/generated/prisma/enums';
import { ELIGIBILITY, isClosed, manilaDate, shiftLabel } from '@/lib/display';
import type { Rates, Target } from '@/lib/pay';
import type { MatchResult, Pay } from '@/lib/types';
import { Icon } from './icons';
import { StatusSelect } from './status-select';
import { Logo, PayBlock, Pill, ScoreRing } from './ui';

const CHIPS = 4;
type Props = {
  job: { id: string; title: string; company: string; matchScore: number | null; employmentType: string | null; applicationStatus: ApplicationStatus | null; statusChangedAt: Date | null; isActive: boolean; expiresAt: Date | null };
  match: MatchResult | null; pay: Pay | null; rates: Rates | null; target: Target; link: { label: string; url: string }; now: Date; order: number;
};

export function JobCard({ job, match, pay, rates, target, link, now, order }: Props) {
  const eligibility = ELIGIBILITY[match?.eligibility?.status ?? 'UNKNOWN'], skills = match?.skillsFound ?? [], shift = shiftLabel(match);
  return <li className="card" style={{ '--order': order } as React.CSSProperties}>
    <div className="card-head"><Logo company={job.company} /><div className="names"><span>{job.company}</span><Link href={`/jobs/${job.id}`}>{job.title}</Link></div><ScoreRing score={job.matchScore ?? 0} /></div>
    <div className="pills">
      <Pill icon="pin" tone={eligibility.tone}>{eligibility.label}</Pill>
      <Pill icon="jobs">{job.employmentType ?? 'Type not stated'}</Pill>
      <Pill icon="scans" title={match?.schedule?.hours ? `${match.schedule.hours} PH time` : undefined}>{shift === 'Not stated' ? 'Shift not stated' : `${shift}${/overlap|Rotating|Flexible/.test(shift) ? '' : ' shift'}`}</Pill>
    </div>
    <PayBlock pay={pay} rates={rates} target={target} />
    <p className="skills">{skills.length ? <>{skills.slice(0, CHIPS).join(' · ')}{skills.length > CHIPS && ` · +${skills.length - CHIPS}`}</> : match?.limited ? 'Open the listing to see skills, shift and pay' : 'No matching skills listed'}</p>
    <div className="card-foot"><StatusSelect jobId={job.id} title={job.title} status={job.applicationStatus} />
      {job.applicationStatus && <span className="muted">{isClosed(job, now) ? <strong className="warn">Listing closed</strong> : job.statusChangedAt && manilaDate(job.statusChangedAt)}</span>}
      <a className="open" href={link.url} target="_blank" rel="noreferrer" aria-label={`${link.label}: ${job.title}`} title={link.label}><Icon name="open" size={18} /></a></div>
  </li>;
}
