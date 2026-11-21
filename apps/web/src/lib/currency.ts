import 'server-only';
import type { Currency } from '@edu/shared';

/** Courses are sold in euros only. */
export function getCurrency(): Currency {
  return 'EUR';
}
