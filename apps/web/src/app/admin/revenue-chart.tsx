'use client';
import { TimeSeriesChart } from '@/components/charts/time-series-chart';
import { formatMoney } from '@/lib/format';

export function RevenueChart({ series }: { series: { date: string; grossUsd: number }[] }) {
  return <TimeSeriesChart title="Gross sales per day (USD)" height={300} data={series.map((s) => ({ date: s.date, value: s.grossUsd }))} format={(v) => formatMoney(Math.round(v), 'USD').replace('.00', '')} />;
}
