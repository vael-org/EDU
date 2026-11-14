import type { Currency } from '@prisma/client';

export const DEFAULT_COMMISSION_BPS = 3000; // platform keeps 30%
export const DEFAULT_REFUND_WINDOW_DAYS = 14;

export const priceIn = (c: { priceUsd: number; priceMmk: number }, currency: Currency) =>
  currency === 'USD' ? c.priceUsd : c.priceMmk;

/** Splits a sale between platform and instructor. Rounds in the instructor's favour. */
export function splitRevenue(amount: number, commissionBps: number) {
  const platformFee = Math.floor((amount * commissionBps) / 10_000);
  return { platformFee, instructorShare: amount - platformFee };
}

/** Converts minor units to USD cents for reporting. MMK has no minor unit. */
export function toUsdCents(amount: number, currency: Currency, usdToMmk: number) {
  return currency === 'USD' ? amount : Math.round((amount / usdToMmk) * 100);
}
