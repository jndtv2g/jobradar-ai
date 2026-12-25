'use client';
import { useEffect } from 'react';

/** Registers the worker that shows the offline page and notifications. Off in development, where it would get in the way. */
export function OfflineSupport() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') navigator.serviceWorker?.register('/sw.js').catch(() => { /* The site works without it. */ });
  }, []);
  return null;
}
