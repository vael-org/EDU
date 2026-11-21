export const DEFAULT_COMMISSION_BPS = 3000; // platform keeps 30%
export const DEFAULT_REFUND_WINDOW_DAYS = 14;

/** Courses are sold in euros only; amounts are euro cents. */
export const priceIn = (c: { priceEur: number }) => c.priceEur;

/** Splits a sale between platform and instructor. Rounds in the instructor's favour. */
export function splitRevenue(amount: number, commissionBps: number) {
  const platformFee = Math.floor((amount * commissionBps) / 10_000);
  return { platformFee, instructorShare: amount - platformFee };
}
