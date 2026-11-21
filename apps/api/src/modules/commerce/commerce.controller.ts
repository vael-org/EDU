import { Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AddToCartSchema, CheckoutSchema, SimulatePaymentSchema } from '@edu/shared';
import type { z } from 'zod';
import { Authenticated, AuthUser, CurrentUser } from '../../common/decorators/auth';
import { ZBody } from '../../common/decorators/zod';
import { CommerceService } from './commerce.service';

@ApiTags('commerce')
@Controller()
@Authenticated()
export class CommerceController {
  constructor(private readonly commerce: CommerceService) {}

  @Get('cart')
  cart(@CurrentUser() u: AuthUser) {
    return this.commerce.cart(u.id);
  }

  @Post('cart')
  @ApiOperation({ summary: 'addToCart' })
  add(@CurrentUser() u: AuthUser, @ZBody(AddToCartSchema) b: z.output<typeof AddToCartSchema>) {
    return this.commerce.addToCart(u, b.courseId);
  }

  @Delete('cart/:courseId')
  @ApiOperation({ summary: 'removeFromCart' })
  remove(@CurrentUser() u: AuthUser, @Param('courseId') courseId: string) {
    return this.commerce.removeFromCart(u.id, courseId);
  }

  @Post('courses/:id/enroll')
  @ApiOperation({ summary: 'enrollFreeCourse' })
  enrollFree(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.commerce.enrollFree(u, id);
  }

  @Post('checkout')
  @ApiOperation({ summary: 'checkout: creates an order + payment through the chosen gateway adapter' })
  checkout(@CurrentUser() u: AuthUser, @ZBody(CheckoutSchema) b: z.output<typeof CheckoutSchema>) {
    return this.commerce.checkout(u, b);
  }

  @Get('payments/:id')
  @ApiOperation({ summary: 'verifyPaymentStatus (polling fallback)' })
  payment(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.commerce.paymentForOrder(u, id);
  }

  @Post('payments/:id/simulate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'DEMO ONLY: simulated provider confirms or declines the payment' })
  simulate(@CurrentUser() u: AuthUser, @Param('id') id: string, @ZBody(SimulatePaymentSchema) b: z.output<typeof SimulatePaymentSchema>) {
    return this.commerce.simulate(u, id, b.outcome);
  }

  @Get('me/orders')
  @ApiOperation({ summary: 'getPurchaseHistory' })
  orders(@CurrentUser() u: AuthUser) {
    return this.commerce.orders(u.id);
  }

  @Get('me/orders/:id')
  @ApiOperation({ summary: 'Order / invoice detail' })
  order(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.commerce.order(u, id);
  }
}
