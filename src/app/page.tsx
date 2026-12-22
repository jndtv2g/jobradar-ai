import { prisma } from '@/lib/prisma';
import type { MatchResult } from '@/lib/types';
export const dynamic = 'force-dynamic';
function Eligibility({ match }: { match: MatchResult | null }) {
  if (!match?.eligibility) return null;
  const { status, reason, evidence } = match.eligibility;
  return <p style={{ color: '#475569', fontSize: 14 }}>Philippines: <strong>{status.toLowerCase()}</strong>. {reason}{evidence ? <> (<q>{evidence}</q>)</> : null}</p>;
}
export default async function Home() {
  const [jobs, latestRun, total] = await Promise.all([
    prisma.job.findMany({ orderBy: [{ matchScore: 'desc' }, { discoveredAt: 'desc' }], take: 50 }),
    prisma.scanRun.findFirst({ orderBy: { startedAt: 'desc' } }),
    prisma.job.count()
  ]);
  return <main style={{ maxWidth: 1100, margin: '48px auto', padding: '0 24px' }}>
    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}><div><p style={{ color: '#64748b', marginBottom: 6 }}>PERSONAL JOB DISCOVERY</p><h1 style={{ fontSize: 36, margin: 0 }}>JobRadar AI</h1><p style={{ color: '#64748b' }}>Find relevant opportunities before they disappear.</p></div><span style={{ background: '#e7f8ed', color: '#18743b', padding: '8px 12px', borderRadius: 20 }}>MVP · Email alerts enabled when configured</span></header>
    <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, margin: '28px 0' }}>
      {[['Jobs discovered', total], ['Latest scan', latestRun?.status ?? 'Not run'], ['New jobs last scan', latestRun?.jobsNew ?? 0], ['Email alerts last scan', latestRun?.alertsSent ?? 0]].map(([label,value]) => <div key={String(label)} style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: 12, padding: 18 }}><div style={{ color: '#64748b', fontSize: 13 }}>{label}</div><strong style={{ fontSize: 25 }}>{value}</strong></div>)}
    </section>
    <h2>Recent opportunities</h2>
    {jobs.length === 0 ? <div style={{ background: 'white', border: '1px solid #e5e7eb', padding: 24, borderRadius: 12 }}><strong>No jobs discovered yet.</strong><p>Configure JOB_SOURCES_JSON, set up the database, and trigger the first scan.</p></div> : <div style={{ display: 'grid', gap: 12 }}>{jobs.map(job => <article key={job.id} style={{ background: 'white', border: '1px solid #e5e7eb', padding: 18, borderRadius: 12 }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><div><h3 style={{ margin: '0 0 6px' }}>{job.title}</h3><div style={{ color: '#64748b' }}>{job.company} · {job.location ?? 'Location unspecified'}</div></div><strong style={{ whiteSpace: 'nowrap' }}>{job.matchScore ?? 0}/100</strong></div><p>{job.matchSummary}</p><Eligibility match={job.matchReasons as MatchResult | null} /><a href={job.canonicalUrl} target="_blank" rel="noreferrer">Open original listing ↗</a><small style={{ display: 'block', color: '#64748b', marginTop: 10 }}>First discovered {job.discoveredAt.toLocaleString('en-PH', { timeZone: 'Asia/Manila' })} PHT</small></article>)}</div>}
  </main>;
}
