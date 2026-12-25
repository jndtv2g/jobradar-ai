'use client';
import { useEffect, useState, useTransition } from 'react';
import { deleteSubscription, saveSubscription, sendTest } from '@/app/push-actions';

type State = 'checking' | 'unsupported' | 'blocked' | 'off' | 'on';
const WORKER = '/sw.js';

const toBase64Url = (key: ArrayBuffer | null | undefined) => (key ? btoa(String.fromCharCode(...new Uint8Array(key))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '');
const currentSubscription = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();

/** Turns notifications on or off for this device only. */
export function Notifications({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<State>('checking');
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  const [working, start] = useTransition();

  useEffect(() => {
    const check = async (): Promise<State> => {
      if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return 'unsupported';
      if (Notification.permission === 'denied') return 'blocked';
      const subscription = await currentSubscription();
      if (!subscription) return 'off';
      // Made for an older key, so nothing sent now would arrive.
      if (toBase64Url(subscription.options.applicationServerKey) !== publicKey) { await subscription.unsubscribe(); return 'off'; }
      // Repairs a device the server has forgotten.
      return (await saveSubscription(subscription.toJSON())).ok ? 'on' : 'off';
    };
    check().catch((): State => 'off').then(setState);
  }, [publicKey]);

  const run = (work: () => Promise<string>) => start(async () => {
    setNote(null);
    try { setNote({ bad: false, text: await work() }); }
    catch (error) { setNote({ bad: true, text: error instanceof Error ? error.message : 'Something went wrong.' }); }
  });
  const must = (result: { ok: boolean; error?: string }) => { if (!result.ok) throw new Error(result.error); };

  const turnOn = () => run(async () => {
    // First, because iPhones only allow the question directly after a tap.
    const permission = await Notification.requestPermission();
    if (permission === 'denied') setState('blocked');
    if (permission !== 'granted') throw new Error('Notifications were not allowed.');
    await navigator.serviceWorker.register(WORKER);
    const subscription = await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey })
      // Browsers explain this badly: iPhones can say you refused just after you agreed.
      .catch(() => { throw new Error('This device could not register. In its settings, turn notifications for JobRadar off and on, then try again.'); });
    const saved = await saveSubscription(subscription.toJSON());
    if (!saved.ok) { await subscription.unsubscribe(); must(saved); }
    setState('on');
    return 'On for this device.';
  });
  const turnOff = () => run(async () => {
    const subscription = await currentSubscription();
    if (subscription) { must(await deleteSubscription(subscription.endpoint)); await subscription.unsubscribe(); }
    setState('off');
    return 'Off for this device.';
  });
  const test = () => run(async () => {
    const subscription = await currentSubscription();
    if (!subscription) { setState('off'); throw new Error('This device is no longer registered. Turn notifications on again.'); }
    must(await sendTest(subscription.endpoint));
    return 'Sent. It should arrive in a few seconds.';
  });

  return <div className="prepare">
    {state === 'checking' && <span className="muted">Checking this device...</span>}
    {state === 'unsupported' && <p className="muted">Not available here. On an iPhone or iPad, add JobRadar to your Home Screen, then open it from there.</p>}
    {state === 'blocked' && <p className="muted">Blocked on this device. Allow notifications for JobRadar in your device or browser settings, then reopen this page.</p>}
    {state === 'off' && <button type="button" className="primary" onClick={turnOn} disabled={working}>{working ? 'Working...' : 'Turn on for this device'}</button>}
    {state === 'on' && <><button type="button" className="secondary" onClick={test} disabled={working}>Send a test</button><button type="button" className="secondary" onClick={turnOff} disabled={working}>Turn off</button></>}
    {note && <span className={note.bad ? 'bad' : 'good'} role={note.bad ? 'alert' : 'status'}>{note.text}</span>}
  </div>;
}
