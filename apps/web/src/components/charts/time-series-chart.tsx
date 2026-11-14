'use client';
import { useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from 'recharts';
import { Table2 } from 'lucide-react';

export interface SeriesPoint {
  date: string; // YYYY-MM-DD
  value: number;
}

const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/**
 * Single-series time chart (one measure, one axis). Area for running money totals,
 * bars for counts. Colour: validated categorical slot 1 (var(--chart-1)).
 */
export function TimeSeriesChart({ data, kind = 'area', format, title, height = 260 }: { data: SeriesPoint[]; kind?: 'area' | 'bar'; format: (v: number) => string; title: string; height?: number }) {
  const [table, setTable] = useState(false);
  const total = data.reduce((s, d) => s + d.value, 0);

  const tooltip = ({ active, payload, label }: TooltipProps<number, string>) =>
    active && payload?.length ? (
      <div className="rounded-lg border bg-card px-3 py-2 text-sm shadow-lg">
        <p className="font-semibold tabular-nums">{format(Number(payload[0]!.value))}</p>
        <p className="text-xs text-muted-foreground">{shortDate(String(label))}</p>
      </div>
    ) : null;

  const axis = { stroke: 'var(--chart-axis)', fontSize: 11, tickLine: false, axisLine: false } as const;

  return (
    <figure className="space-y-2">
      <figcaption className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">{title}</span>
        <button type="button" onClick={() => setTable((v) => !v)} className="flex items-center gap-1 rounded px-2 py-1 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground" aria-pressed={table}>
          <Table2 className="h-3.5 w-3.5" /> {table ? 'Chart' : 'Table'}
        </button>
      </figcaption>
      {table ? (
        <div className="max-h-[260px] overflow-y-auto rounded-md border text-sm">
          <table className="w-full">
            <thead className="sticky top-0 bg-secondary text-left text-xs text-muted-foreground"><tr><th className="px-3 py-2 font-medium">Date</th><th className="px-3 py-2 text-right font-medium">{title}</th></tr></thead>
            <tbody>{data.map((d) => <tr key={d.date} className="border-t"><td className="px-3 py-1.5">{shortDate(d.date)}</td><td className="px-3 py-1.5 text-right tabular-nums">{format(d.value)}</td></tr>)}</tbody>
            <tfoot><tr className="border-t font-semibold"><td className="px-3 py-2">Total</td><td className="px-3 py-2 text-right tabular-nums">{format(total)}</td></tr></tfoot>
          </table>
        </div>
      ) : (
        <div style={{ height }} role="img" aria-label={`${title}: ${format(total)} total over ${data.length} days`}>
          <ResponsiveContainer width="100%" height="100%">
            {kind === 'area' ? (
              <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="fill-chart-1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={28} {...axis} />
                <YAxis tickFormatter={(v) => format(Number(v))} width={64} {...axis} />
                <Tooltip content={tooltip} cursor={{ stroke: 'var(--chart-axis)', strokeWidth: 1 }} />
                <Area type="linear" dataKey="value" stroke="var(--chart-1)" strokeWidth={2} fill="url(#fill-chart-1)" activeDot={{ r: 4, strokeWidth: 2, stroke: 'hsl(var(--card))' }} />
              </AreaChart>
            ) : (
              <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={2}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={28} {...axis} />
                <YAxis allowDecimals={false} tickFormatter={(v) => format(Number(v))} width={40} {...axis} />
                <Tooltip content={tooltip} cursor={{ fill: 'hsl(var(--secondary))' }} />
                <Bar dataKey="value" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={18} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  );
}
