import { PageTitle } from '@/components/ui';
import { manilaTime } from '@/lib/display';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';
const STATUS: Record<string, [string, string]> = { SUCCESS: ['Completed', 'good'], PARTIAL: ['Completed with errors', 'warn'], FAILED: ['Failed', 'bad'], RUNNING: ['Running or interrupted', 'muted'] };

export default async function Scans() {
  const scans = await prisma.scanRun.findMany({ orderBy: { startedAt: 'desc' }, take: 50 });
  return <>
    <div className="top"><PageTitle icon="scans">Scans</PageTitle><p className="muted">The 50 most recent scans.</p></div>
    {scans.length === 0 ? <div className="empty"><strong>No scans yet.</strong></div> : <div className="table"><table>
      <thead><tr><th>Started</th><th>Result</th><th>Sources checked</th><th>Listings</th><th>New jobs</th><th>Jobs emailed</th></tr></thead>
      <tbody>{scans.map(scan => { const [label, tone] = STATUS[scan.status] ?? [scan.status, 'muted']; return <tr key={scan.id}><td>{manilaTime(scan.startedAt)}</td><td className={tone}>{label}{scan.errorMessage && <details><summary>Details</summary><pre>{scan.errorMessage}</pre></details>}</td><td>{scan.sourcesChecked}</td><td>{scan.jobsFound}</td><td>{scan.jobsNew}</td><td>{scan.alertsSent}</td></tr>; })}</tbody>
    </table></div>}
  </>;
}
