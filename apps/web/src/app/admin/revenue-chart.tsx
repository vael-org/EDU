'use client';
import { TimeSeriesChart } from '@/components/charts/time-series-chart';
import { formatMoney } from '@/lib/format';

export function RevenueChart({ series }: { series: { date: string; gross: number }[] }) {
  return <TimeSeriesChart title="Gross sales per day (EUR)" height={300} data={series.map((s) => ({ date: s.date, value: s.gross }))} format={(v) => formatMoney(Math.round(v)).replace(',00', '')} />;
}
