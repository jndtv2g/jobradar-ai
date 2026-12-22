import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/session';

export async function POST() {
  const response = new NextResponse(null, { status: 303, headers: { location: '/login' } });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
