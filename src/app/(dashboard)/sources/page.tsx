import { PageTitle } from '@/components/ui';
import { manilaTime } from '@/lib/display';
import { prisma } from '@/lib/prisma';
import { sourceName } from '@/lib/sources';

export const dynamic = 'force-dynamic';

export default async function Sources() {
  const sources = await prisma.jobSource.findMany({ orderBy: [{ provider: 'asc' }, { board: 'asc' }], include: { runs: { orderBy: { startedAt: 'desc' }, take: 1 } } });
  return <>
    <PageTitle note="JobRadar only sees jobs from these boards and searches.">Sources</PageTitle>
    {sources.length === 0 ? <div className="empty"><strong>No sources yet.</strong><p>Add the starter list with <code>npm run sources -- seed</code>.</p></div> : <div className="table"><table>
      <thead><tr><th>Site</th><th>Board or search</th><th>Status</th><th>Listings</th><th>New</th><th>Checked every</th><th>Last success</th></tr></thead>
      <tbody>{sources.map(source => {
        const run = source.runs[0];
        const [status, tone] = !source.enabled ? ['Off', 'muted'] : source.lastError ? [`Failing: ${source.lastError}`, 'bad'] : !run ? ['Not checked yet', 'muted'] : run.complete || (source.provider === 'linkedin' && !run.jobsInvalid) ? ['Working', 'good'] : ['Working, some listings skipped', 'warn'];
        return <tr key={source.id}><td>{sourceName(source.provider)}</td><td>{source.board}</td><td className={tone}><span className="dot" />{status}</td><td>{run?.jobsFound ?? '-'}</td><td>{run?.jobsNew ?? '-'}</td><td>{source.pollIntervalMinutes} min</td><td>{source.lastSuccessAt ? manilaTime(source.lastSuccessAt) : '-'}</td></tr>;
      })}</tbody>
    </table></div>}
  </>;
}
