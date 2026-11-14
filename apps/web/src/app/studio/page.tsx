import { DollarSign, GraduationCap, Star, Users } from 'lucide-react';
import Link from 'next/link';
import { StatCard } from '@/components/stat-card';
import { StatusBadge } from '@/components/status-badge';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatCompactUsd, formatMoney, formatNumber } from '@/lib/format';
import { getMe } from '@/lib/me';
import { StudioCharts } from './studio-charts';
import { NewCourseButton } from './new-course-button';
import type { StudioStats } from './types';

export const metadata = { title: 'Studio' };

export default async function StudioDashboard() {
  const me = await getMe();
  const [stats, categories] = await Promise.all([api<StudioStats>('/instructor/stats'), api<{ id: string; nameEn: string }[]>('/categories')]);
  const s = stats.totals;
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Welcome back, {me.name.split(' ')[0]}</h1>
          <p className="text-sm text-muted-foreground">Here is how your courses are doing.</p>
        </div>
        <NewCourseButton categories={categories} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total students" value={formatNumber(s.students)} hint={`+${s.newStudents30d} in the last 30 days`} icon={Users} />
        <StatCard label="Lifetime earnings" value={formatCompactUsd(s.lifetimeEarningsUsd)} hint={`${formatMoney(s.availableUsd, 'USD')} available · ${formatMoney(s.pendingUsd, 'USD')} pending`} icon={DollarSign} />
        <StatCard label="Average rating" value={s.avgRating ? s.avgRating.toFixed(2) : '—'} hint="Across all reviewed courses" icon={Star} />
        <StatCard label="Courses" value={String(s.courses)} hint={`${s.published} published`} icon={GraduationCap} />
      </div>

      <StudioCharts series={stats.series} />

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="font-semibold">Course performance</h2>
          <Link href="/studio/courses" className="text-sm font-medium text-primary hover:underline">Manage courses</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr><th className="px-5 py-3 font-medium">Course</th><th className="px-5 py-3 font-medium">Status</th><th className="px-5 py-3 text-right font-medium">Students</th><th className="px-5 py-3 text-right font-medium">Rating</th><th className="px-5 py-3 text-right font-medium">Avg. progress</th><th className="px-5 py-3 text-right font-medium">Completions</th><th className="px-5 py-3 text-right font-medium">Earnings</th></tr>
            </thead>
            <tbody className="divide-y">
              {stats.courses.map((c) => (
                <tr key={c.id} className="hover:bg-secondary/30">
                  <td className="px-5 py-3"><Link href={`/studio/courses/${c.id}`} className="font-medium hover:text-primary">{c.title}</Link></td>
                  <td className="px-5 py-3"><StatusBadge status={c.status} /></td>
                  <td className="px-5 py-3 text-right tabular-nums">{c.students}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{c.ratingCount ? `${c.rating.toFixed(1)} (${c.ratingCount})` : '—'}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{c.avgProgress}%</td>
                  <td className="px-5 py-3 text-right tabular-nums">{c.completions}</td>
                  <td className="px-5 py-3 text-right font-medium tabular-nums">{formatMoney(c.earningsUsd, 'USD')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
