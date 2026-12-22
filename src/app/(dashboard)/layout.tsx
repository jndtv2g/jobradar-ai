import Link from 'next/link';
import { Footer } from '@/components/footer';
import { Icon } from '@/components/icons';
import { Nav } from '@/components/nav';
import { ThemeToggle } from '@/components/theme-toggle';

export default function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="shell">
    <a href="#content" className="skip">Skip to content</a>
    <header className="side"><Link href="/" className="brand"><span className="mark"><Icon name="radar" size={20} /></span>JobRadar</Link><Nav />
      <div className="side-foot"><ThemeToggle />{process.env.DASHBOARD_PASSWORD && <form method="post" action="/api/logout"><button className="signout">Sign out</button></form>}</div>
    </header>
    <div className="page"><main id="content">{children}</main><Footer /></div>
  </div>;
}
