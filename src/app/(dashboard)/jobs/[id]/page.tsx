import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '@/components/icons';
import { KitSection } from '@/components/kit-view';
import { StatusSelect } from '@/components/status-select';
import { Logo, Score } from '@/components/ui';
import { ELIGIBILITY, isClosed, manilaTime, matchOf, shiftLabel } from '@/lib/display';
import { jobLinks, withListings } from '@/lib/links';
import { comparePay, describePay, payOf } from '@/lib/pay';
import { prisma } from '@/lib/prisma';
import { loadProfile } from '@/lib/profile';
import { loadRates } from '@/lib/rates';

export const dynamic = 'force-dynamic';
// Writing a kit runs as an action on this page and can take a minute or two.
export const maxDuration = 150;

export default async function JobDetail({ params }: { params: Promise<{ id: string }> }) {
  const job = await prisma.job.findUnique({ where: { id: (await params).id }, include: withListings });
  if (!job) notFound();
  const exchange = await loadRates(), target = loadProfile(), pay = payOf(job);
  const match = matchOf(job), eligibility = ELIGIBILITY[match?.eligibility?.status ?? 'UNKNOWN'];
  const facts: [string, string][] = [
    ['Location', job.location ?? 'Not stated'], ['Type', job.employmentType ?? 'Not stated'],
    ['Pay', describePay(pay, comparePay(pay, exchange?.rates ?? null, target))],
    ...(pay ? [['Your target', `₱${target.minSalaryPhpMonthly.toLocaleString('en-US')} to ${target.maxSalaryPhpMonthly.toLocaleString('en-US')} a month`] as [string, string]] : []),
    ...(pay && pay.currency !== 'PHP' && exchange ? [['Exchange rate from', exchange.date.toLocaleDateString('en-PH', { timeZone: 'UTC', dateStyle: 'medium' })] as [string, string]] : []),
    ['Shift in PH time', match?.schedule?.hours ? `${shiftLabel(match)}, ${match.schedule.hours}` : shiftLabel(match)],
    ...(match?.schedule ? [['Hours in the listing', match.schedule.evidence] as [string, string]] : []),
    ['Employer based in', match?.employer?.country ?? 'Not stated'],
    ['Found', manilaTime(job.discoveredAt)], ['Published', job.publishedAt ? manilaTime(job.publishedAt) : 'Not stated'],
    ...(job.applicationStatus && job.statusChangedAt ? [['Status changed', manilaTime(job.statusChangedAt)] as [string, string]] : []),
    ['Emailed', job.notifiedAt ? manilaTime(job.notifiedAt) : 'No']
  ];
  return <article className="detail">
    <Link href="/" className="back"><Icon name="back" size={16} />All jobs</Link>
    <header className="card-head"><Logo company={job.company} /><div className="names"><span>{job.company}</span><h1>{job.title}</h1></div><Score score={job.matchScore ?? 0} /></header>
    {isClosed(job) && <p className="warn" role="status"><strong>This listing has closed.</strong> The link may no longer work.</p>}
    <div className="actions"><StatusSelect jobId={job.id} title={job.title} status={job.applicationStatus} />{jobLinks(job).map((link, i) => <a key={link.url} className={i === 0 ? 'primary' : 'secondary'} href={link.url} target="_blank" rel="noreferrer">{link.label}</a>)}</div>
    <div className="columns">
      <section className="box"><h2>Why it matched</h2><ul>{match?.reasons.map(r => <li key={r}>{r}</li>)}</ul></section>
      <section className="box"><h2>Check before applying</h2>{match?.concerns.length ? <ul>{match.concerns.map(c => <li key={c}>{c}</li>)}</ul> : <p className="muted">Nothing flagged.</p>}</section>
      <section className="box"><h2>Can you apply from the Philippines?</h2><p><strong className={eligibility.tone}>{eligibility.label}.</strong> {match?.eligibility?.reason}</p>{match?.eligibility?.evidence && <blockquote>{match.eligibility.evidence}</blockquote>}</section>
      <section className="box"><h2>Details</h2><dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>
    </div>
    <KitSection jobId={job.id} />
    <section className="box"><h2>Description</h2><p className="description">{job.description || 'No description provided.'}</p></section>
  </article>;
}
