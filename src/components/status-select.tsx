'use client';
import type { ApplicationStatus } from '@/generated/prisma/enums';
import { useOptimistic, useState, useTransition } from 'react';
import { setApplicationStatus } from '@/app/actions';
import { Icon } from './icons';

const OPTIONS: [ApplicationStatus, string][] = [['SAVED', 'Saved'], ['APPLIED', 'Applied'], ['INTERVIEWING', 'Interviewing'], ['OFFER', 'Offer'], ['REJECTED', 'Rejected'], ['NOT_INTERESTED', 'Not interested']];

export function StatusSelect({ jobId, title, status }: { jobId: string; title: string; status: ApplicationStatus | null }) {
  const [saving, startSaving] = useTransition();
  const [shown, show] = useOptimistic<string>(status ?? '');
  const [failed, setFailed] = useState(false);
  const change = (next: string) => startSaving(async () => {
    show(next);
    setFailed(!await setApplicationStatus(jobId, next).catch(() => false));
  });
  return <span className="status">
    <span className="select"><select value={shown} disabled={saving} data-set={shown || undefined} aria-label={`Application status for ${title}`} onChange={event => change(event.target.value)}>
      <option value="">{status ? 'Stop tracking' : 'Track this job'}</option>
      {OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select><Icon name="down" size={16} /></span>
    {failed && <span className="bad" role="alert">Not saved</span>}
  </span>;
}
