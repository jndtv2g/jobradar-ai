import { cookies } from 'next/headers';
import { KitError } from './kit';
import { checkAccess, SESSION_COOKIE } from './session';

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

/** Actions can be called directly, so each one checks the session itself. */
export async function guarded<T>(work: () => Promise<Result<T>>): Promise<Result<T>> {
  if (await checkAccess((await cookies()).get(SESSION_COOKIE)?.value) !== 'allowed') return { ok: false, error: 'Sign in again.' };
  try { return await work(); }
  catch (error) {
    if (error instanceof KitError) return { ok: false, error: error.message };
    console.error('Action failed:', error);
    return { ok: false, error: 'Something went wrong. Nothing was saved.' };
  }
}
