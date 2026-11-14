import { Global, Module } from '@nestjs/common';
import { CommerceController } from './commerce.controller';
import { CommerceService } from './commerce.service';
import { FulfillmentService } from './fulfillment.service';
import { GatewayRegistry } from './gateways/gateway.registry';

@Global()
@Module({
  controllers: [CommerceController],
  providers: [CommerceService, FulfillmentService, GatewayRegistry],
  exports: [FulfillmentService],
})
export class CommerceModule {}
