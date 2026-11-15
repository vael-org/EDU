import type { ReactNode } from 'react';
import { ConsoleShell } from '@/components/console/console-shell';
import { api } from '@/lib/api';
import { requireRole } from '@/lib/me';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const me = await requireRole('ADMIN');
  const counts = await api<{ pendingCourses: number; pendingPayments: number; openReports: number }>('/admin/overview/counts');
  return (
    <ConsoleShell
      user={me}
      title="Admin"
      nav={[
        { href: '/admin', label: 'Revenue', icon: 'LayoutDashboard', exact: true },
        { href: '/admin/courses', label: 'Course review', icon: 'ShieldCheck', badge: counts.pendingCourses },
        { href: '/admin/payments', label: 'Payments', icon: 'CreditCard', badge: counts.pendingPayments },
        { href: '/admin/reports', label: 'Reports', icon: 'Flag', badge: counts.openReports },
        { href: '/admin/users', label: 'Users', icon: 'Users' },
        { href: '/studio', label: 'Studio', icon: 'GraduationCap' },
      ]}
    >
      {children}
    </ConsoleShell>
  );
}
