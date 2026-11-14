import type { Payment, PaymentProvider } from '@prisma/client';

export interface GatewaySession {
  providerRef: string | null;
  /** Where the client goes next to pay (hosted page / deep link / QR screen). */
  next: 'pay' | 'upload_proof';
}

/**
 * Adapter every payment provider implements. Adding a gateway (PayPal, AYA Pay,
 * Wave Pay…) means one class + one line in GatewayRegistry; checkout and
 * fulfillment never change.
 */
export interface PaymentGateway {
  readonly provider: PaymentProvider;
  createSession(payment: Payment): Promise<GatewaySession>;
}
