import { ShoppingCart, X } from 'lucide-react';
import Link from 'next/link';
import type { CartDto } from '@edu/shared';
import { CourseCover } from '@/components/course-cover';
import { EmptyState } from '@/components/empty-state';
import { Price } from '@/components/price';
import { RatingStars } from '@/components/rating-stars';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { getCurrency } from '@/lib/currency';
import { getT } from '@/lib/i18n';
import { CheckoutPanel, RemoveButton } from './checkout-panel';

export const metadata = { title: 'Cart' };

export default async function CartPage() {
  const t = getT();
  const currency = getCurrency();
  const cart = await api<CartDto>('/cart');

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-bold tracking-tight">{t('cart.title')}</h1>
      {cart.items.length === 0 ? (
        <div className="mt-8">
          <EmptyState icon={ShoppingCart} title={t('cart.empty')} body={t('cart.emptyBody')} action={<Button asChild><Link href="/courses">{t('cart.browse')}</Link></Button>} />
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
          <section>
            <p className="mb-3 text-sm font-medium text-muted-foreground">{t('cart.items', { count: cart.items.length })}</p>
            <ul className="divide-y rounded-xl border">
              {cart.items.map((c) => (
                <li key={c.id} className="flex gap-4 p-4">
                  <Link href={`/courses/${c.slug}`} className="w-24 shrink-0 overflow-hidden rounded-lg sm:w-44">
                    <CourseCover title={c.title} slug={c.slug} icon={c.category?.icon} src={c.thumbnailUrl} size="sm" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link href={`/courses/${c.slug}`} className="font-semibold hover:text-primary">{c.title}</Link>
                    <p className="text-sm text-muted-foreground">{c.instructor.name}</p>
                    {c.ratingCount > 0 && (
                      <p className="mt-1 flex items-center gap-1.5 text-sm"><span className="font-semibold">{c.ratingAvg.toFixed(1)}</span><RatingStars value={c.ratingAvg} size={12} /></p>
                    )}
                    {/* Phone: price and remove sit under the title instead of in a third column. */}
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 sm:hidden">
                      <Price course={c} currency={currency} />
                      <RemoveButton courseId={c.id} label={t('cart.remove')} icon={<X className="h-3.5 w-3.5" />} />
                    </div>
                  </div>
                  <div className="hidden shrink-0 flex-col items-end justify-between sm:flex">
                    <Price course={c} currency={currency} />
                    <RemoveButton courseId={c.id} label={t('cart.remove')} icon={<X className="h-3.5 w-3.5" />} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <CheckoutPanel totals={cart.totals} />
        </div>
      )}
    </div>
  );
}
