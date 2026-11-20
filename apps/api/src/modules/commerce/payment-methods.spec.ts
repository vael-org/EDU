import { CheckoutSchema } from '@edu/shared';
import type { Env } from '../../config/env';
import { GatewayRegistry } from './gateways/gateway.registry';

/** Bank transfer and the Myanmar methods are refused at two separate layers; each is tested on its own. */
describe('payment methods', () => {
  describe('checkout input (layer 1)', () => {
    it.each(['IDEAL', 'STRIPE'])('accepts %s in euros', (provider) => {
      expect(CheckoutSchema.safeParse({ currency: 'EUR', provider }).success).toBe(true);
    });
    it.each(['BANK_TRANSFER', 'KBZPAY', 'AYAPAY', 'WAVEPAY', 'PAYPAL'])('refuses %s', (provider) => {
      expect(CheckoutSchema.safeParse({ currency: 'EUR', provider }).success).toBe(false);
    });
    it.each(['USD', 'MMK'])('refuses currency %s', (currency) => {
      expect(CheckoutSchema.safeParse({ currency, provider: 'IDEAL' }).success).toBe(false);
    });
  });

  describe('gateway registry (layer 2)', () => {
    const registry = (simulated: boolean) => new GatewayRegistry({ PAYMENTS_SIMULATED: simulated } as Env);

    it('offers simulated iDEAL and card in demo mode', () => {
      expect(registry(true).get('IDEAL').provider).toBe('IDEAL');
      expect(registry(true).get('STRIPE').provider).toBe('STRIPE');
    });
    it.each(['BANK_TRANSFER', 'KBZPAY'] as const)('has no gateway for %s', (provider) => {
      expect(() => registry(true).get(provider)).toThrow('is not available');
    });
    it('offers no payment method at all outside demo mode until a real provider is connected', () => {
      expect(() => registry(false).get('IDEAL')).toThrow('is not available');
      expect(() => registry(false).get('STRIPE')).toThrow('is not available');
    });
  });
});
