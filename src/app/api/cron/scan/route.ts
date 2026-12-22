import { after, NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { finishScan, startScan } from '@/lib/scan';
import { sameSecret } from '@/lib/secrets';

export const runtime = 'nodejs';
export const maxDuration = 300;

/** Replies at once, because schedulers give up long before a slow scan ends. Results are on the Scans page. */
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !sameSecret(request.headers.get('authorization') ?? '', `Bearer ${secret}`)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const scan = await startScan();
    if (!scan) return NextResponse.json({ status: 'already running' });
    after(() => finishScan(scan).catch(error => console.error('Scan failed:', error)));
    return NextResponse.json({ status: 'started', runId: scan.id }, { status: 202 });
  } catch (error) {
    console.error('Could not start scan:', error);
    return NextResponse.json({ error: 'Could not start scan' }, { status: 500 });
  }
}
