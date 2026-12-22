import Link from 'next/link';
import { manilaTime } from '@/lib/display';
import { estimateCost, kitConfigured } from '@/lib/kit';
import type { Kit } from '@/lib/kit';
import { prisma } from '@/lib/prisma';
import { CopyButton } from './copy-button';
import { PrepareKit } from './prepare-kit';

export async function KitSection({ jobId }: { jobId: string }) {
  const [saved, profiles] = await Promise.all([prisma.applicationKit.findFirst({ where: { jobId }, orderBy: { createdAt: 'desc' } }), prisma.candidateProfile.count()]);
  const kit = saved?.content as unknown as Kit | undefined;
  return <section className="box kit"><h2>Application kit</h2>
    {!kitConfigured() ? <p className="muted">Add a Claude API key to turn this on. The README explains how.</p> : profiles === 0 ? <p className="muted">First add your resume on the <Link href="/profile" className="link">Profile page</Link>.</p> : <PrepareKit jobId={jobId} again={Boolean(kit)} />}
    {saved && kit && <>
      <p className="muted">Draft from {manilaTime(saved.createdAt)}, about ${estimateCost(saved).toFixed(2)}. <strong className="warn">Check every claim before you send it.</strong></p>
      <h3>Put these first</h3>
      <ul>{kit.highlights.map((h, i) => <li key={i}><strong>{h.requirement}:</strong> {h.point}{h.verified ? <blockquote>{h.resumeQuote}</blockquote> : <span className="bad"> Not found in your resume, so check this one.</span>}</li>)}</ul>
      <h3>Cover letter <CopyButton text={kit.coverLetter} label="cover letter" /></h3>
      <p className="letter">{kit.coverLetter}</p>
      {kit.answers.length > 0 && <><h3>Draft answers</h3><dl className="qa">{kit.answers.map((a, i) => <div key={i}><dt>{a.question}</dt><dd>{a.answer ? <>{a.answer} <CopyButton text={a.answer} label={`answer to ${a.question}`} /></> : <span className="warn">You need to answer this one.</span>}</dd></div>)}</dl></>}
      {kit.gaps.length > 0 && <><h3>Gaps to be honest about</h3><ul>{kit.gaps.map((g, i) => <li key={i}><strong>{g.requirement}:</strong> {g.advice}</li>)}</ul></>}
      {kit.questionsToAsk.length > 0 && <><h3>Ask the employer</h3><ul>{kit.questionsToAsk.map((q, i) => <li key={i}>{q}</li>)}</ul></>}
    </>}
  </section>;
}
