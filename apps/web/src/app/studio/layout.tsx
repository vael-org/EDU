import type { ReactNode } from 'react';
import { ConsoleShell } from '@/components/console/console-shell';
import { requireRole } from '@/lib/me';

export default async function StudioLayout({ children }: { children: ReactNode }) {
  const me = await requireRole('INSTRUCTOR', 'ADMIN');
  return (
    <ConsoleShell user={me} title="Studio" nav={[{ href: '/studio', label: 'Dashboard', icon: 'LayoutDashboard', exact: true }, { href: '/studio/courses', label: 'Courses', icon: 'BookOpen' }, { href: '/messages', label: 'Messages', icon: 'MessageCircle' }]}>
      {children}
    </ConsoleShell>
  );
}
