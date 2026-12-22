import Link from 'next/link';
import { Icon } from '@/components/icons';
import { Nav } from '@/components/nav';
import { ThemeToggle } from '@/components/theme-toggle';

export default function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="shell">
    <aside className="sidebar">
      <Link href="/" className="brand"><Icon name="radar" size={24} />JobRadar</Link><Nav />
      <div className="sidebar-foot"><ThemeToggle />{process.env.DASHBOARD_PASSWORD && <form className="signout" method="post" action="/api/logout"><button>Sign out</button></form>}</div>
    </aside>
    <main className="panel">{children}</main>
  </div>;
}
