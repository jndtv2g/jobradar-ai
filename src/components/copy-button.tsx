'use client';
import { useState } from 'react';

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setState('done'); } catch { setState('failed'); }
    setTimeout(() => setState('idle'), 2000);
  };
  return <button type="button" className="secondary small" onClick={copy} aria-label={`Copy ${label}`}><span aria-live="polite">{{ idle: 'Copy', done: 'Copied', failed: 'Copy failed' }[state]}</span></button>;
}
