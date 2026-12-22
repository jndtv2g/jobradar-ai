'use client';
import { useState, useTransition } from 'react';
import { prepareKit } from '@/app/kit-actions';

export function PrepareKit({ jobId, again }: { jobId: string; again: boolean }) {
  const [working, start] = useTransition();
  const [error, setError] = useState('');
  const run = () => start(async () => {
    setError('');
    const result = await prepareKit(jobId).catch(() => ({ ok: false as const, error: 'It took too long or the connection dropped. Reload to see if it finished.' }));
    if (!result.ok) setError(result.error);
  });
  return <div className="prepare">
    <button type="button" className={again ? 'secondary' : 'primary'} onClick={run} disabled={working}>{working ? 'Writing, up to 2 minutes...' : again ? 'Write a new draft' : 'Prepare application'}</button>
    <span className={error ? 'bad' : 'muted'} role={error ? 'alert' : undefined}>{error || 'Uses your Claude credit, usually around $0.10.'}</span>
  </div>;
}
