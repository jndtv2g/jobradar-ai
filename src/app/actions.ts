'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { isStatus } from '@/lib/display';
import { prisma } from '@/lib/prisma';
import { checkAccess, SESSION_COOKIE } from '@/lib/session';

/** Saves your decision about a job. An empty status stops tracking it. Returns false if nothing was saved. */
export async function setApplicationStatus(jobId: string, status: string): Promise<boolean> {
  // Actions can be called directly, so do not rely on middleware alone.
  if (await checkAccess((await cookies()).get(SESSION_COOKIE)?.value) !== 'allowed') return false;
  if (typeof jobId !== 'string' || (status !== '' && !isStatus(status))) return false;
  const { count } = await prisma.job.updateMany({ where: { id: jobId }, data: { applicationStatus: isStatus(status) ? status : null, statusChangedAt: status ? new Date() : null } });
  revalidatePath('/', 'layout');
  return count === 1;
}
