import { Footer } from '@/components/footer';
import { Radar } from '@/components/radar';
import { Icon } from '@/components/icons';

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const failed = Boolean((await searchParams).error);
  return <div className="login"><Radar /><main><form className="box" method="post" action="/api/login">
    <h1 className="brand"><span className="mark"><Icon name="radar" size={20} /></span>JobRadar</h1>
    <label htmlFor="password">Password</label>
    <input id="password" name="password" type="password" autoComplete="current-password" required autoFocus aria-describedby={failed ? 'error' : undefined} />
    {failed && <p id="error" className="bad" role="alert">Wrong password. Try again.</p>}
    <button className="primary">Sign in</button>
  </form></main><Footer /></div>;
}
