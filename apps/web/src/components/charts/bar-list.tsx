/**
 * Ranked horizontal bars (magnitude by category) in plain HTML: label + value are
 * text, the bar is the mark; the full value is always visible, so no tooltip gate.
 */
export function BarList({ items, format, title }: { items: { label: string; value: number; sub?: string }[]; format: (v: number) => string; title: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <figure>
      <figcaption className="mb-3 text-sm font-semibold">{title}</figcaption>
      <ul className="space-y-3">
        {items.map((i) => (
          <li key={i.label} className="text-sm">
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <span className="truncate">{i.label}{i.sub && <span className="ml-2 text-xs text-muted-foreground">{i.sub}</span>}</span>
              <span className="shrink-0 font-semibold tabular-nums">{format(i.value)}</span>
            </div>
            <div className="h-2 rounded-full bg-secondary">
              <div className="h-2 rounded-full" style={{ width: `${(i.value / max) * 100}%`, background: 'var(--chart-1)' }} />
            </div>
          </li>
        ))}
      </ul>
    </figure>
  );
}
