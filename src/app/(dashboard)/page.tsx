import Link from 'next/link';
import { ViewTransition } from 'react';
import type { ApplicationStatus } from '@/generated/prisma/enums';
import { Icon } from '@/components/icons';
import { JobCard } from '@/components/job-card';
import { Pending } from '@/components/pending';
import { Radar } from '@/components/radar';
import { TimeAgo } from '@/components/time-ago';
import { PageTitle } from '@/components/ui';
import { jobFilter, matchOf, PAGE_SIZE, parseSearch, searchHref, SHIFT_FILTERS, STATUSES, timeAgo, VIEWS } from '@/lib/display';
import type { Search, ShiftFilter, View } from '@/lib/display';
import { jobLinks, withListings } from '@/lib/links';
import { payOf } from '@/lib/pay';
import { prisma } from '@/lib/prisma';
import { loadProfile } from '@/lib/profile';
import { loadRates } from '@/lib/rates';

export const dynamic = 'force-dynamic';
const HINTS: Partial<Record<ShiftFilter, string>> = { morning: 'Starts 4 to 11 AM', mid: 'Starts 11 AM to 7 PM', night: 'Starts 7 PM to 4 AM. Full night shifts are only under All jobs', unstated: 'The listing does not say' };
const MAX_BLIPS = 60;
const DAY_MS = 86_400_000;
const EVERYTHING = { q: '', contract: false, shift: 'any', status: null } as const;

async function Overview({ now }: { now: Date }) {
  const matches = jobFilter({ ...EVERYTHING, view: 'matches' }, now);
  const [blips, total, fresh, applied, saved, latest] = await Promise.all([
    prisma.job.findMany({ where: matches, orderBy: [{ matchScore: 'desc' }, { id: 'asc' }], select: { id: true, title: true, company: true, matchScore: true }, take: MAX_BLIPS }),
    prisma.job.count({ where: matches }), prisma.job.count({ where: { AND: [matches, { discoveredAt: { gte: new Date(now.getTime() - DAY_MS) } }] } }),
    prisma.job.count({ where: { applicationStatus: { in: ['APPLIED', 'INTERVIEWING', 'OFFER'] } } }), prisma.job.count({ where: { applicationStatus: 'SAVED' } }),
    prisma.scanRun.findFirst({ orderBy: { startedAt: 'desc' }, select: { startedAt: true } })
  ]);
  return <section className="hero">
    <div><h1>{total === 0 ? 'No matches right now' : `${total} ${total === 1 ? 'job fits' : 'jobs fit'} you right now`}</h1>
      <p className="muted"><span className="live" /><span>{latest ? <>Last scan <TimeAgo date={latest.startedAt.toISOString()} initial={timeAgo(latest.startedAt, now)} /></> : 'No scans yet'}</span></p>
      <dl className="stats"><div><dd>{fresh}</dd><dt>Found in 24 hours</dt></div><div><dd>{saved}</dd><dt>Saved</dt></div><div><dd>{applied}</dd><dt>Applied</dt></div></dl></div>
    <Radar blips={blips} />
  </section>;
}

function emptyMessage({ view, q, contract, shift }: Search) {
  if (q || contract || shift !== 'any') return 'Try a different search or turn off a filter. Many listings do not state their hours, and night shifts are only under All jobs.';
  return view === 'mine' ? 'Set a status on any job, such as Saved or Applied, and it appears here.' : 'New jobs appear after the next scan.';
}

export default async function Jobs({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const search = parseSearch(await searchParams), now = new Date(), target = loadProfile();
  const views = Object.keys(VIEWS) as View[];
  const [jobs, exchange, ...counts] = await Promise.all([
    prisma.job.findMany({ where: jobFilter(search, now), orderBy: [...(search.view === 'mine' ? [{ statusChangedAt: 'desc' as const }] : []), { matchScore: 'desc' }, { discoveredAt: 'desc' }, { id: 'asc' }], omit: { description: true }, include: withListings, take: PAGE_SIZE, skip: (search.page - 1) * PAGE_SIZE }),
    loadRates(),
    ...views.map(view => prisma.job.count({ where: jobFilter({ ...search, view, status: null }, now) }))
  ]);
  const total = search.view === 'mine' && search.status ? await prisma.job.count({ where: jobFilter(search, now) }) : counts[views.indexOf(search.view)], pages = Math.ceil(total / PAGE_SIZE);

  return <>
    {search.view === 'matches' && !search.q && search.page === 1 ? <Overview now={now} /> : <PageTitle>{search.q ? `Results for "${search.q}"` : VIEWS[search.view]}</PageTitle>}
    <div className="toolbar">
      <nav className="tabs" aria-label="Job lists">{views.map((view, i) => <Link key={view} href={searchHref(search, { view, status: null })} aria-current={view === search.view ? 'page' : undefined} scroll={false}>{VIEWS[view]}<span>{counts[i]}</span><Pending /></Link>)}</nav>
      <form className="search" role="search" action="/">
        {search.view !== 'matches' && <input type="hidden" name="view" value={search.view} />}
        {search.contract && <input type="hidden" name="contract" value="1" />}
        {search.shift !== 'any' && <input type="hidden" name="shift" value={search.shift} />}
        {search.view === 'mine' && search.status && <input type="hidden" name="status" value={search.status} />}
        <Icon name="search" size={18} /><input key={search.q} type="search" name="q" defaultValue={search.q} placeholder="Find a job or company" aria-label="Find a job or company" />
      </form>
    </div>
    <div className="filters">
      {search.view === 'mine' && <nav aria-label="Application status"><span>Status</span><Link href={searchHref(search, { status: null })} aria-current={!search.status ? 'true' : undefined} scroll={false}>All tracked</Link>{(Object.keys(STATUSES) as ApplicationStatus[]).map(status => <Link key={status} href={searchHref(search, { status })} aria-current={status === search.status ? 'true' : undefined} scroll={false}>{STATUSES[status]}</Link>)}</nav>}
      <nav aria-label="Shift in Philippine time"><span>Shift, PH time</span>{(Object.keys(SHIFT_FILTERS) as ShiftFilter[]).map(shift => <Link key={shift} href={searchHref(search, { shift })} aria-current={shift === search.shift ? 'true' : undefined} title={HINTS[shift]} scroll={false}>{SHIFT_FILTERS[shift]}</Link>)}</nav>
      <nav aria-label="Contract type"><Link href={searchHref(search, { contract: !search.contract })} aria-current={search.contract ? 'true' : undefined} scroll={false}>Contractor only{search.contract ? ': on' : ''}</Link></nav>
    </div>
    {jobs.length === 0 ? <div className="empty"><strong>Nothing on the radar here</strong><p>{emptyMessage(search)}</p></div> : <ul className="grid">{jobs.map((job, i) =>
      <ViewTransition key={job.id} enter="none"><JobCard job={job} match={matchOf(job)} pay={payOf(job)} rates={exchange?.rates ?? null} target={target} link={jobLinks(job, now)[0]} now={now} order={Math.min(i, 11)} /></ViewTransition>)}</ul>}
    {pages > 1 && <nav className="pager" aria-label="Pages">{search.page > 1 ? <Link href={searchHref(search, { page: search.page - 1 })}>Previous</Link> : <span />}<span className="muted">Page {search.page} of {pages}</span>{search.page < pages ? <Link href={searchHref(search, { page: search.page + 1 })}>Next</Link> : <span />}</nav>}
  </>;
}
