import type { ApplicationStatus } from '@/generated/prisma/client';
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { StatusSelect } from '@/components/status-select';
import { Logo, PageTitle, Score } from '@/components/ui';
import { ELIGIBILITY, isClosed, jobFilter, manilaDate, manilaTime, matchOf, PAGE_SIZE, parseSearch, searchHref, SHIFT_FILTERS, shiftLabel, STATUSES, VIEWS } from '@/lib/display';
import type { ShiftFilter, View } from '@/lib/display';
import { jobLinks, withListings } from '@/lib/links';
import { comparePay, listedPay, PAY_STATUS, payOf, pesoPay } from '@/lib/pay';
import { prisma } from '@/lib/prisma';
import { loadProfile } from '@/lib/profile';
import { loadRates } from '@/lib/rates';

export const dynamic = 'force-dynamic';
const CHIPS = 3;
const HINTS: Partial<Record<ShiftFilter, string>> = { morning: 'Starts 4 to 11 AM', mid: 'Starts 11 AM to 7 PM', night: 'Starts 7 PM to 4 AM. Full night shifts are only under All jobs', unstated: 'The listing does not say' };

export default async function Jobs({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const search = parseSearch(await searchParams), now = new Date();
  const views = Object.keys(VIEWS) as View[];
  const target = loadProfile();
  const [jobs, latest, exchange, ...counts] = await Promise.all([
    prisma.job.findMany({ where: jobFilter(search, now), orderBy: [...(search.view === 'mine' ? [{ statusChangedAt: 'desc' as const }] : []), { matchScore: 'desc' }, { discoveredAt: 'desc' }, { id: 'asc' }], omit: { description: true }, include: withListings, take: PAGE_SIZE, skip: (search.page - 1) * PAGE_SIZE }),
    prisma.scanRun.findFirst({ orderBy: { startedAt: 'desc' } }),
    loadRates(),
    ...views.map(view => prisma.job.count({ where: jobFilter({ ...search, view, status: null }, now) }))
  ]);
  const total = search.view === 'mine' && search.status ? await prisma.job.count({ where: jobFilter(search, now) }) : counts[views.indexOf(search.view)], pages = Math.ceil(total / PAGE_SIZE);

  return <>
    <div className="top"><PageTitle icon="jobs">Jobs</PageTitle><p className="muted">{latest ? `Last scan: ${manilaTime(latest.startedAt)}` : 'No scans yet'}</p></div>
    <div className="toolbar">
      <nav className="tabs" aria-label="Job lists">{views.map((view, i) => <Link key={view} href={searchHref(search, { view, status: null })} aria-current={view === search.view ? 'page' : undefined}>{VIEWS[view]} <span>{counts[i]}</span></Link>)}</nav>
      <Link className="toggle" href={searchHref(search, { contract: !search.contract })} data-on={search.contract || undefined}>Contractor only{search.contract ? ': on' : ''}</Link>
      <form className="search" role="search" action="/">
        {search.view !== 'matches' && <input type="hidden" name="view" value={search.view} />}
        {search.contract && <input type="hidden" name="contract" value="1" />}
        {search.shift !== 'any' && <input type="hidden" name="shift" value={search.shift} />}
        {search.view === 'mine' && search.status && <input type="hidden" name="status" value={search.status} />}
        <Icon name="search" /><input key={search.q} type="search" name="q" defaultValue={search.q} placeholder="Find a job or company" aria-label="Find a job or company" />
      </form>
    </div>
    {search.view === 'mine' && <nav className="shifts" aria-label="Application status"><span className="muted">Status</span><Link href={searchHref(search, { status: null })} aria-current={!search.status ? 'true' : undefined}>All tracked</Link>{(Object.keys(STATUSES) as ApplicationStatus[]).map(status => <Link key={status} href={searchHref(search, { status })} aria-current={status === search.status ? 'true' : undefined}>{STATUSES[status]}</Link>)}</nav>}
    <nav className="shifts" aria-label="Shift in Philippine time"><span className="muted">Shift (PH time)</span>{(Object.keys(SHIFT_FILTERS) as ShiftFilter[]).map(shift => <Link key={shift} href={searchHref(search, { shift })} aria-current={shift === search.shift ? 'true' : undefined} title={HINTS[shift]}>{SHIFT_FILTERS[shift]}</Link>)}</nav>
    {jobs.length === 0 ? <div className="empty"><strong>No jobs here.</strong><p>{search.view === 'mine' && !search.q && !search.contract && search.shift === 'any' ? 'Set a status on any job, such as Saved or Applied, and it appears here.' : search.q || search.contract || search.shift !== 'any' ? 'Try a different search or turn off a filter. Many listings do not state their hours, and night shifts are only under All jobs.' : 'New jobs appear after the next scan.'}</p></div> : <ul className="grid">{jobs.map(job => {
      const match = matchOf(job), [link] = jobLinks(job, now), skills = match?.skillsFound ?? [];
      const eligibility = ELIGIBILITY[match?.eligibility?.status ?? 'UNKNOWN'];
      const pay = payOf(job), compared = comparePay(pay, exchange?.rates ?? null, target), payStatus = PAY_STATUS[compared.status];
      return <li key={job.id} className="card">
        <div className="card-head"><Logo company={job.company} /><div className="names"><span>{job.company}</span><Link href={`/jobs/${job.id}`}>{job.title}</Link></div><a className="tile" href={link.url} target="_blank" rel="noreferrer" aria-label={`${link.label}: ${job.title}`} title={link.label}><Icon name="open" /></a></div>
        <dl><div><dt>Match score</dt><dd><Score score={job.matchScore ?? 0} /></dd></div><div><dt>Philippines</dt><dd className={eligibility.tone}>{eligibility.label}</dd></div><div><dt>Type</dt><dd>{job.employmentType ?? 'Not stated'}</dd></div><div><dt>Pay</dt><dd>{pay && <><span className="pay">{listedPay(pay)}</span>{pesoPay(pay, compared) && <span className="pay muted">{pesoPay(pay, compared)}</span>}</>}<span className={pay ? `pay ${payStatus.tone}` : undefined} title={compared.status === 'UNCLEAR' ? compared.note ?? undefined : undefined}>{payStatus.label}</span></dd></div><div><dt>Shift</dt><dd title={match?.schedule?.hours ? `${match.schedule.hours} PH time` : undefined}>{shiftLabel(match)}</dd></div></dl>
        <div className="chips">{skills.slice(0, CHIPS).map(skill => <span key={skill}>{skill}</span>)}{skills.length > CHIPS && <span>+{skills.length - CHIPS}</span>}{skills.length === 0 && <span className="faint">No matching skills listed</span>}</div>
        <div className="card-foot"><StatusSelect jobId={job.id} title={job.title} status={job.applicationStatus} />{job.applicationStatus && <span className="muted">{isClosed(job, now) ? <strong className="warn">Listing closed</strong> : job.statusChangedAt && manilaDate(job.statusChangedAt)}</span>}</div>
      </li>;
    })}</ul>}
    {pages > 1 && <nav className="pager" aria-label="Pages">{search.page > 1 ? <Link href={searchHref(search, { page: search.page - 1 })}>Previous</Link> : <span />}<span className="muted">Page {search.page} of {pages}</span>{search.page < pages ? <Link href={searchHref(search, { page: search.page + 1 })}>Next</Link> : <span />}</nav>}
  </>;
}
