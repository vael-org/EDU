import { CreditCard, DollarSign, Landmark, ShoppingBag, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { BarList } from '@/components/charts/bar-list';
import { StatCard } from '@/components/stat-card';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatCompactUsd, formatMoney, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { RevenueChart } from './revenue-chart';

export const metadata = { title: 'Revenue · Admin' };

interface Revenue {
  days: number;
  usdToMmk: number;
  totals: { grossUsd: number; platformUsd: number; instructorUsd: number; sales: number; orders: number; newUsers: number; enrollments: number; previousPeriodSales: number };
  byCurrency: { USD: number; MMK: number };
  series: { date: string; grossUsd: number; platformUsd: number; orders: number }[];
  topCourses: { title: string; slug: string; instructor: string; grossUsd: number; sales: number }[];
  topInstructors: { name: string; grossUsd: number; earningsUsd: number; sales: number }[];
}

const RANGES = [7, 30, 90, 365];

export default async function AdminRevenue({ searchParams }: { searchParams: { days?: string } }) {
  const days = RANGES.includes(Number(searchParams.days)) ? Number(searchParams.days) : 30;
  const r = await api<Revenue>(`/admin/revenue?days=${days}`);
  const delta = r.totals.previousPeriodSales ? Math.round(((r.totals.sales - r.totals.previousPeriodSales) / r.totals.previousPeriodSales) * 100) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Revenue</h1>
          <p className="text-sm text-muted-foreground">All amounts in USD; MMK converted at {formatNumber(r.usdToMmk)} Ks / $.</p>
        </div>
        {/* Date range first, one row above the charts; scopes everything below */}
        <nav className="flex rounded-lg border bg-background p-1" aria-label="Date range">
          {RANGES.map((d) => (
            <Link key={d} href={`/admin?days=${d}`} aria-current={d === days ? 'true' : undefined}
              className={cn('rounded-md px-3 py-1.5 text-sm font-medium', d === days ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
              {d === 365 ? '12 months' : `${d} days`}
            </Link>
          ))}
        </nav>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Gross sales" value={formatCompactUsd(r.totals.grossUsd)} hint={`${r.totals.sales} course sales in ${r.totals.orders} orders${delta !== null ? ` · ${delta >= 0 ? '+' : ''}${delta}% vs previous period` : ''}`} icon={DollarSign} />
        <StatCard label="Platform revenue" value={formatCompactUsd(r.totals.platformUsd)} hint="30% commission" icon={Landmark} />
        <StatCard label="Instructor earnings" value={formatCompactUsd(r.totals.instructorUsd)} hint="Owed to instructors" icon={CreditCard} />
        <StatCard label="New learners" value={formatNumber(r.totals.newUsers)} hint={`${formatNumber(r.totals.enrollments)} enrollments (incl. free)`} icon={UserPlus} />
      </div>

      <Card className="p-5"><RevenueChart series={r.series} /></Card>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <BarList title="Top courses by gross sales" format={(v) => formatMoney(v, 'USD')} items={r.topCourses.map((c) => ({ label: c.title, sub: `${c.sales} sales`, value: c.grossUsd }))} />
        </Card>
        <Card className="space-y-5 p-5">
          <div>
            <p className="mb-3 text-sm font-semibold">Sales by currency</p>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-secondary/60 p-3"><dt className="text-muted-foreground">Kyat</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{formatMoney(r.byCurrency.MMK, 'MMK')}</dd></div>
              <div className="rounded-lg bg-secondary/60 p-3"><dt className="text-muted-foreground">US Dollar</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{formatMoney(r.byCurrency.USD, 'USD')}</dd></div>
            </dl>
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold">Top instructors</p>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-1.5 font-medium">Instructor</th><th className="py-1.5 text-right font-medium">Sales</th><th className="py-1.5 text-right font-medium">Earned</th></tr></thead>
              <tbody className="divide-y">{r.topInstructors.map((i) => <tr key={i.name}><td className="py-2">{i.name}</td><td className="py-2 text-right tabular-nums">{i.sales}</td><td className="py-2 text-right font-medium tabular-nums">{formatMoney(i.earningsUsd, 'USD')}</td></tr>)}</tbody>
            </table>
          </div>
        </Card>
      </div>
      <p className="flex items-center gap-2 text-xs text-muted-foreground"><ShoppingBag className="h-3.5 w-3.5" /> CSV/XLSX export and instructor payouts are outside the demo scope.</p>
    </div>
  );
}
