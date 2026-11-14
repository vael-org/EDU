import { z } from 'zod';
import { CurrencySchema } from './catalog';

export const CheckoutProviderSchema = z.enum(['STRIPE', 'KBZPAY', 'BANK_TRANSFER']);
export type CheckoutProvider = z.infer<typeof CheckoutProviderSchema>;

export const AddToCartSchema = z.object({ courseId: z.string().min(1) });
export const CheckoutSchema = z.object({
  currency: CurrencySchema,
  provider: CheckoutProviderSchema,
  /** Defaults to everything in the cart. */
  courseIds: z.array(z.string()).min(1).max(20).optional(),
});
export type CheckoutInput = z.input<typeof CheckoutSchema>;

export const SimulatePaymentSchema = z.object({ outcome: z.enum(['success', 'fail']) });
export const PaymentProofSchema = z.object({
  transferRef: z.string().trim().min(3).max(100),
  bankName: z.string().trim().max(100).optional(),
});
