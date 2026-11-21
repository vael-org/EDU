import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { PaymentProvider } from '@prisma/client';
import { ErrorCode } from '@edu/shared';
import { AppException } from '../../../common/app-exception';
import { ENV, type Env } from '../../../config/env';
import type { PaymentGateway } from './payment-gateway';
import { SimulatedGateway } from './simulated.gateway';

@Injectable()
export class GatewayRegistry {
  private readonly gateways = new Map<PaymentProvider, PaymentGateway>();

  constructor(@Inject(ENV) env: Env) {
    if (env.PAYMENTS_SIMULATED) {
      this.gateways.set('IDEAL', new SimulatedGateway('IDEAL'));
      this.gateways.set('STRIPE', new SimulatedGateway('STRIPE'));
    }
    // Production: no payment method is registered until a real provider is connected.
    // Register it here (e.g. a Stripe or Mollie gateway for 'IDEAL' and 'STRIPE' / card).
  }

  get(provider: PaymentProvider): PaymentGateway {
    const g = this.gateways.get(provider);
    if (!g) throw new AppException(ErrorCode.BAD_REQUEST, HttpStatus.BAD_REQUEST, `${provider} is not available`);
    return g;
  }
}
