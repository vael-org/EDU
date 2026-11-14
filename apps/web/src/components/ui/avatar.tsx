import { initials } from '@/lib/format';
import { cn } from '@/lib/utils';

const TONES = ['bg-indigo-100 text-indigo-700', 'bg-emerald-100 text-emerald-700', 'bg-amber-100 text-amber-800', 'bg-rose-100 text-rose-700', 'bg-sky-100 text-sky-700', 'bg-violet-100 text-violet-700'];

export function Avatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  const tone = TONES[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % TONES.length];
  if (src) {
    return <img src={src} alt="" className={cn('h-9 w-9 shrink-0 rounded-full object-cover', className)} />;
  }
  return (
    <span aria-hidden className={cn('inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold', tone, className)}>
      {initials(name) || '?'}
    </span>
  );
}
