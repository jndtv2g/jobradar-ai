import { Footer } from '@/components/footer';
import { Icon } from '@/components/icons';

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const failed = Boolean((await searchParams).error);
  return <div className="login"><main><form className="box" method="post" action="/api/login">
    <h1 className="brand"><Icon name="radar" size={24} />JobRadar</h1>
    <label htmlFor="password">Password</label>
    <input id="password" name="password" type="password" autoComplete="current-password" required autoFocus aria-describedby={failed ? 'error' : undefined} />
    {failed && <p id="error" className="bad" role="alert">Wrong password. Try again.</p>}
    <button className="primary">Sign in</button>
  </form></main><Footer /></div>;
}
