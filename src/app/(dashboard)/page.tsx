import Link from 'next/link';
import { Icon } from '@/components/icons';
import { Logo, PageTitle, Score } from '@/components/ui';
import { ELIGIBILITY, jobFilter, manilaTime, matchOf, PAGE_SIZE, parseSearch, searchHref, SHIFT_FILTERS, shiftLabel, VIEWS } from '@/lib/display';
import type { ShiftFilter, View } from '@/lib/display';
import { jobLinks, withListings } from '@/lib/links';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';
const CHIPS = 3;
const HINTS: Partial<Record<ShiftFilter, string>> = { morning: 'Starts 4 to 11 AM', mid: 'Starts 11 AM to 7 PM', night: 'Starts 7 PM to 4 AM. Full night shifts are only under All jobs', unstated: 'The listing does not say' };

export default async function Jobs({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const search = parseSearch(await searchParams), now = new Date();
  const views = Object.keys(VIEWS) as View[];
  const [jobs, latest, ...counts] = await Promise.all([
    prisma.job.findMany({ where: jobFilter(search, now), orderBy: [{ matchScore: 'desc' }, { discoveredAt: 'desc' }, { id: 'asc' }], omit: { description: true }, include: withListings, take: PAGE_SIZE, skip: (search.page - 1) * PAGE_SIZE }),
    prisma.scanRun.findFirst({ orderBy: { startedAt: 'desc' } }),
    ...views.map(view => prisma.job.count({ where: jobFilter({ ...search, view }, now) }))
  ]);
  const total = counts[views.indexOf(search.view)], pages = Math.ceil(total / PAGE_SIZE);

  return <>
    <div className="top"><PageTitle icon="jobs">Jobs</PageTitle><p className="muted">{latest ? `Last scan: ${manilaTime(latest.startedAt)}` : 'No scans yet'}</p></div>
    <div className="toolbar">
      <nav className="tabs" aria-label="Job lists">{views.map((view, i) => <Link key={view} href={searchHref(search, { view })} aria-current={view === search.view ? 'page' : undefined}>{VIEWS[view]} <span>{counts[i]}</span></Link>)}</nav>
      <Link className="toggle" href={searchHref(search, { contract: !search.contract })} data-on={search.contract || undefined}>Contractor only{search.contract ? ': on' : ''}</Link>
      <form className="search" role="search" action="/">
        {search.view !== 'matches' && <input type="hidden" name="view" value={search.view} />}
        {search.contract && <input type="hidden" name="contract" value="1" />}
        {search.shift !== 'any' && <input type="hidden" name="shift" value={search.shift} />}
        <Icon name="search" /><input key={search.q} type="search" name="q" defaultValue={search.q} placeholder="Find a job or company" aria-label="Find a job or company" />
      </form>
    </div>
    <nav className="shifts" aria-label="Shift in Philippine time"><span className="muted">Shift (PH time)</span>{(Object.keys(SHIFT_FILTERS) as ShiftFilter[]).map(shift => <Link key={shift} href={searchHref(search, { shift })} aria-current={shift === search.shift ? 'true' : undefined} title={HINTS[shift]}>{SHIFT_FILTERS[shift]}</Link>)}</nav>
    {jobs.length === 0 ? <div className="empty"><strong>No jobs here.</strong><p>{search.q || search.contract || search.shift !== 'any' ? 'Try a different search or turn off a filter. Many listings do not state their hours, and night shifts are only under All jobs.' : 'New jobs appear after the next scan.'}</p></div> : <ul className="grid">{jobs.map(job => {
      const match = matchOf(job), [link] = jobLinks(job, now), skills = match?.skillsFound ?? [];
      const eligibility = ELIGIBILITY[match?.eligibility?.status ?? 'UNKNOWN'];
      return <li key={job.id} className="card">
        <div className="card-head"><Logo company={job.company} /><div className="names"><span>{job.company}</span><Link href={`/jobs/${job.id}`}>{job.title}</Link></div><a className="tile" href={link.url} target="_blank" rel="noreferrer" aria-label={`${link.label}: ${job.title}`} title={link.label}><Icon name="open" /></a></div>
        <dl><div><dt>Match score</dt><dd><Score score={job.matchScore ?? 0} /></dd></div><div><dt>Philippines</dt><dd className={eligibility.tone}>{eligibility.label}</dd></div><div><dt>Type</dt><dd>{job.employmentType ?? 'Not stated'}</dd></div><div><dt>Shift</dt><dd title={match?.schedule?.hours ? `${match.schedule.hours} PH time` : undefined}>{shiftLabel(match)}</dd></div></dl>
        <div className="chips">{skills.slice(0, CHIPS).map(skill => <span key={skill}>{skill}</span>)}{skills.length > CHIPS && <span>+{skills.length - CHIPS}</span>}{skills.length === 0 && <span className="faint">No matching skills listed</span>}</div>
      </li>;
    })}</ul>}
    {pages > 1 && <nav className="pager" aria-label="Pages">{search.page > 1 ? <Link href={searchHref(search, { page: search.page - 1 })}>Previous</Link> : <span />}<span className="muted">Page {search.page} of {pages}</span>{search.page < pages ? <Link href={searchHref(search, { page: search.page + 1 })}>Next</Link> : <span />}</nav>}
  </>;
}
