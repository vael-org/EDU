import type { Payment, PaymentProvider } from '@prisma/client';

export interface GatewaySession {
  providerRef: string | null;
  /** Where the client goes next to pay (hosted page / redirect to the bank). */
  next: 'pay';
}

/**
 * Adapter every payment provider implements. Adding a gateway (e.g. Stripe or Mollie for
 * iDEAL and cards) means one class + one line in GatewayRegistry; checkout and
 * fulfillment never change.
 */
export interface PaymentGateway {
  readonly provider: PaymentProvider;
  createSession(payment: Payment): Promise<GatewaySession>;
}
