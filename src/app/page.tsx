import { prisma } from '@/lib/prisma';
import { jobLinks, withListings } from '@/lib/links';
import { sourceName } from '@/lib/sources';
import type { MatchResult } from '@/lib/types';
export const dynamic = 'force-dynamic';
function Eligibility({ match }: { match: MatchResult | null }) {
  if (!match?.eligibility) return null;
  const { status, reason, evidence } = match.eligibility;
  return <p style={{ color: '#475569', fontSize: 14 }}>Philippines: <strong>{status.toLowerCase()}</strong>. {reason}{evidence ? <> (<q>{evidence}</q>)</> : null}</p>;
}
export default async function Home() {
  const now = new Date();
  const [jobs, latestRun, total, sources] = await Promise.all([
    prisma.job.findMany({ where: { isActive: true, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, orderBy: [{ matchScore: 'desc' }, { discoveredAt: 'desc' }], include: withListings, take: 50 }),
    prisma.scanRun.findFirst({ orderBy: { startedAt: 'desc' } }),
    prisma.job.count({ where: { isActive: true } }),
    prisma.jobSource.findMany({ orderBy: [{ provider: 'asc' }, { board: 'asc' }], include: { runs: { orderBy: { startedAt: 'desc' }, take: 1 } } })
  ]);
  return <main style={{ maxWidth: 1100, margin: '48px auto', padding: '0 24px' }}>
    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}><div><p style={{ color: '#64748b', marginBottom: 6 }}>PERSONAL JOB DISCOVERY</p><h1 style={{ fontSize: 36, margin: 0 }}>JobRadar AI</h1><p style={{ color: '#64748b' }}>Find relevant opportunities before they disappear.</p></div><span style={{ background: '#e7f8ed', color: '#18743b', padding: '8px 12px', borderRadius: 20 }}>MVP · Email alerts enabled when configured</span></header>
    <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, margin: '28px 0' }}>
      {[['Jobs discovered', total], ['Latest scan', latestRun?.status ?? 'Not run'], ['New jobs last scan', latestRun?.jobsNew ?? 0], ['Jobs emailed last scan', latestRun?.alertsSent ?? 0]].map(([label,value]) => <div key={String(label)} style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: 12, padding: 18 }}><div style={{ color: '#64748b', fontSize: 13 }}>{label}</div><strong style={{ fontSize: 25 }}>{value}</strong></div>)}
    </section>
    <h2>Recent opportunities</h2>
    {jobs.length === 0 ? <div style={{ background: 'white', border: '1px solid #e5e7eb', padding: 24, borderRadius: 12 }}><strong>No jobs discovered yet.</strong><p>Add sources with <code>npm run sources -- seed</code>, then trigger a scan.</p></div> : <div style={{ display: 'grid', gap: 12 }}>{jobs.map(job => <article key={job.id} style={{ background: 'white', border: '1px solid #e5e7eb', padding: 18, borderRadius: 12 }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><div><h3 style={{ margin: '0 0 6px' }}>{job.title}</h3><div style={{ color: '#64748b' }}>{job.company} · {job.location ?? 'Location unspecified'}</div></div><strong style={{ whiteSpace: 'nowrap' }}>{job.matchScore ?? 0}/100</strong></div><p>{job.matchSummary}</p><Eligibility match={job.matchReasons as MatchResult | null} /><div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>{jobLinks(job).map(link => <a key={link.url} href={link.url} target="_blank" rel="noreferrer">{link.label} ↗</a>)}</div><small style={{ display: 'block', color: '#64748b', marginTop: 10 }}>First discovered {job.discoveredAt.toLocaleString('en-PH', { timeZone: 'Asia/Manila' })} PHT</small></article>)}</div>}
    <h2>Sources</h2>
    <p style={{ color: '#64748b' }}>JobRadar only sees jobs from these boards and searches.</p>
    {sources.length === 0 ? <p>No sources yet.</p> : <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', background: 'white', borderCollapse: 'collapse', fontSize: 14 }}>
      <thead><tr>{['Source', 'Status', 'Listings', 'New', 'Last success (PHT)'].map(h => <th key={h} style={{ textAlign: 'left', padding: 10, borderBottom: '1px solid #e5e7eb' }}>{h}</th>)}</tr></thead>
      <tbody>{sources.map(s => { const run = s.runs[0]; return <tr key={s.id}>{[
        `${sourceName(s.provider)}: ${s.board}`,
        !s.enabled ? 'Disabled' : s.lastError ? `Failing: ${s.lastError}` : !run ? 'Not checked yet' : run.complete ? 'OK' : 'OK, some listings skipped',
        run?.jobsFound ?? '-', run?.jobsNew ?? '-', s.lastSuccessAt?.toLocaleString('en-PH', { timeZone: 'Asia/Manila' }) ?? '-'
      ].map((cell, i) => <td key={i} style={{ padding: 10, borderBottom: '1px solid #f1f5f9' }}>{cell}</td>)}</tr>; })}</tbody>
    </table></div>}
  </main>;
}
