'use client';
import { TimeSeriesChart } from '@/components/charts/time-series-chart';
import { Card } from '@/components/ui/card';
import { formatMoney } from '@/lib/format';

/** Two measures, two charts — never a dual axis. */
export function StudioCharts({ series }: { series: { date: string; enrollments: number; earningsUsd: number }[] }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-5">
        <TimeSeriesChart title="New students per day (30 days)" kind="bar" data={series.map((s) => ({ date: s.date, value: s.enrollments }))} format={(v) => String(Math.round(v))} />
      </Card>
      <Card className="p-5">
        <TimeSeriesChart title="Your earnings per day (USD)" data={series.map((s) => ({ date: s.date, value: s.earningsUsd }))} format={(v) => formatMoney(v, 'USD').replace('.00', '')} />
      </Card>
    </div>
  );
}
