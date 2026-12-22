import Link from 'next/link';
import { Icon } from '@/components/icons';
import { Nav } from '@/components/nav';

export default function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="shell">
    <aside className="sidebar">
      <Link href="/" className="brand"><Icon name="radar" size={24} />JobRadar</Link><Nav />
      {process.env.DASHBOARD_PASSWORD && <form className="signout" method="post" action="/api/logout"><button>Sign out</button></form>}
    </aside>
    <main className="panel">{children}</main>
  </div>;
}
