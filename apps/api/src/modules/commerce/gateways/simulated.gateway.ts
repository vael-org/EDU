import { randomBytes } from 'node:crypto';
import type { Payment, PaymentProvider } from '@prisma/client';
import type { GatewaySession, PaymentGateway } from './payment-gateway';

/**
 * Demo stand-in for Stripe / KBZPay. Creates a provider reference; the web app shows a
 * realistic payment screen and reports the outcome to /payments/:id/simulate, which goes
 * through the same idempotent fulfillment path a real webhook would.
 */
export class SimulatedGateway implements PaymentGateway {
  constructor(readonly provider: PaymentProvider) {}
  async createSession(_payment: Payment): Promise<GatewaySession> {
    return { providerRef: `sim_${this.provider.toLowerCase()}_${randomBytes(9).toString('hex')}`, next: 'pay' };
  }
}

/** Manual bank transfer: learner uploads a screenshot, an admin approves. */
export class BankTransferGateway implements PaymentGateway {
  readonly provider = 'BANK_TRANSFER' as const;
  async createSession(): Promise<GatewaySession> {
    return { providerRef: null, next: 'upload_proof' };
  }
}
