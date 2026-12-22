'use client';
import { useEffect, useState } from 'react';
import { timeAgo } from '@/lib/display';

/** Starts with the server's wording, then keeps itself up to date. */
export function TimeAgo({ date, initial }: { date: string; initial: string }) {
  const [text, setText] = useState(initial);
  useEffect(() => {
    const timer = setInterval(() => setText(timeAgo(new Date(date), new Date())), 30_000);
    return () => clearInterval(timer);
  }, [date]);
  return <time dateTime={date}>{text}</time>;
}
