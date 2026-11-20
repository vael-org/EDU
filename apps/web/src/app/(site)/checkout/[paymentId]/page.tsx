import { notFound } from 'next/navigation';
import type { OrderDto } from '@edu/shared';
import { api, ApiError } from '@/lib/api';
import { PaymentFlow } from './payment-flow';

export const metadata = { title: 'Payment' };

interface PaymentView {
  id: string;
  provider: string;
  status: string;
  amount: number;
  currency: string;
  providerRef: string | null;
  order: OrderDto;
}

export default async function PaymentPage({ params }: { params: { paymentId: string } }) {
  let payment: PaymentView;
  try {
    payment = await api<PaymentView>(`/payments/${params.paymentId}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  return (
    <div className="container-page max-w-5xl py-10">
      <PaymentFlow payment={payment} />
    </div>
  );
}
