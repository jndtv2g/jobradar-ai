'use client';
import { useRef, useState, useTransition } from 'react';
import { deleteProfile, extractResume, saveProfile } from '@/app/kit-actions';

type Props = { resumeText: string; answers: Record<string, string>; fields: Record<string, string>; canRead: boolean; saved: boolean };

export function ProfileForm({ resumeText, answers, fields, canRead, saved }: Props) {
  const [text, setText] = useState(resumeText);
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  const [working, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);
  const run = (work: () => Promise<{ ok: boolean; error?: string }>, success: string) => start(async () => {
    setNote(null);
    const result = await work().catch(() => ({ ok: false, error: 'The connection dropped. Try again.' }));
    setNote(result.ok ? { bad: false, text: success } : { bad: true, text: result.error ?? 'Something went wrong.' });
  });
  const read = () => {
    const form = new FormData();
    if (file.current?.files?.[0]) form.set('resume', file.current.files[0]);
    run(async () => { const result = await extractResume(form); if (result.ok) setText(result.text); return result; }, 'Read. Check the text below, then save.');
  };
  return <form className="profile" onSubmit={event => {
    // Not a form action: React would clear what you typed if saving failed.
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => saveProfile(form), 'Saved.');
  }}>
    <section className="box"><h2>Resume</h2>
      {canRead ? <div className="upload"><input ref={file} type="file" accept="application/pdf" aria-label="Resume PDF" /><button type="button" className="secondary" onClick={read} disabled={working}>Read PDF</button></div> : <p className="muted">To read a PDF, add a Claude API key. You can also paste the text below.</p>}
      <p className="muted">Reading sends the PDF to Claude. It is not stored here; only the text you save is. Correct anything that is wrong, because drafts rely on it.</p>
      <label htmlFor="resumeText">Resume text</label>
      <textarea id="resumeText" name="resumeText" rows={18} value={text} onChange={event => setText(event.target.value)} required />
    </section>
    <section className="box"><h2>Your standard answers</h2><p className="muted">Used as written in drafts. Leave blank anything you want to answer case by case.</p>
      {Object.entries(fields).map(([key, label]) => <div key={key} className="field"><label htmlFor={key}>{label}</label><input id={key} name={key} defaultValue={answers[key] ?? ''} maxLength={500} /></div>)}
    </section>
    <div className="prepare"><button className="primary" disabled={working}>{working ? 'Working...' : 'Save'}</button>
      {saved && <button type="button" className="secondary" disabled={working} onClick={() => { if (confirm('Delete your resume, answers and all drafts?')) run(async () => { const result = await deleteProfile(); if (result.ok) setText(''); return result; }, 'Deleted.'); }}>Delete my data</button>}
      {note && <span className={note.bad ? 'bad' : 'good'} role={note.bad ? 'alert' : 'status'}>{note.text}</span>}
    </div>
  </form>;
}
