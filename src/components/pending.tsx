'use client';
import { useLinkStatus } from 'next/link';

/** A dot inside a link that shows while its page loads. */
export function Pending() {
  const { pending } = useLinkStatus();
  return <span className="pending" data-on={pending || undefined} aria-hidden="true" />;
}
