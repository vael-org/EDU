import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import type { OrderDto } from '@edu/shared';
import { api, ApiError } from '@/lib/api';
import { PaymentFlow } from './payment-flow';

export const metadata = { title: 'Payment' };

interface PaymentView {
  id: string;
  provider: 'STRIPE' | 'KBZPAY' | 'BANK_TRANSFER';
  status: string;
  amount: number;
  currency: 'USD' | 'MMK';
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
  const qrSvg = payment.provider === 'KBZPAY'
    ? await QRCode.toString(`kbzpay://pay?merchant=EDU&ref=${payment.providerRef}&amount=${payment.amount}`, { type: 'svg', margin: 1, color: { dark: '#0b2f6b', light: '#ffffff' } })
    : null;
  return (
    <div className="container-page max-w-5xl py-10">
      <PaymentFlow payment={payment} qrSvg={qrSvg} />
    </div>
  );
}
