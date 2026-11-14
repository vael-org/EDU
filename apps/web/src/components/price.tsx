import type { Currency } from '@edu/shared';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

export function Price({ course, currency, className, freeLabel = 'Free' }: { course: { isFree: boolean; priceUsd: number; priceMmk: number }; currency: Currency; className?: string; freeLabel?: string }) {
  if (course.isFree) return <span className={cn('font-bold text-success', className)}>{freeLabel}</span>;
  return <span className={cn('font-bold', className)}>{formatMoney(currency === 'USD' ? course.priceUsd : course.priceMmk, currency)}</span>;
}
