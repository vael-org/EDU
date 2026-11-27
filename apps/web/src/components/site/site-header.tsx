import { MessageCircle, ShoppingCart } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';
import type { CartDto } from '@edu/shared';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { getT } from '@/lib/i18n';
import { getViewer } from '@/lib/me';
import { NotificationsBell } from './notifications-bell';
import { PrefsSwitcher } from './prefs-switcher';
import { SearchBox } from './search-box';
import { UserMenu } from './user-menu';

export async function SiteHeader() {
  const t = getT();
  const viewer = await getViewer();
  const [cart, notes, chats] = viewer
    ? await Promise.all([
        api<CartDto>('/cart').catch(() => null),
        api<{ unread: number }>('/me/notifications').catch(() => ({ unread: 0 })),
        api<{ unread: number }>('/chats/unread').catch(() => ({ unread: 0 })),
      ])
    : [null, { unread: 0 }, { unread: 0 }];
  const cartCount = cart?.items.length ?? 0;

  return (
    <header className="no-print sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="container-page flex h-16 items-center gap-4">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex">
          <Button asChild variant="ghost" size="sm"><Link href="/courses">{t('nav.browse')}</Link></Button>
          {viewer && <Button asChild variant="ghost" size="sm"><Link href="/my-learning">{t('nav.myLearning')}</Link></Button>}
          {/* Guests and learners: the way in to teaching (after applying, to where the application stands). */}
          {(!viewer || viewer.role === 'LEARNER') && (
            <Button asChild variant="ghost" size="sm"><Link href={viewer?.instructorStatus ? '/teach/status' : '/teach'}>{t('nav.teach')}</Link></Button>
          )}
        </nav>
        <Suspense>
          <SearchBox placeholder={t('nav.search')} className="hidden flex-1 sm:block lg:max-w-xl" />
        </Suspense>
        <div className="ml-auto flex items-center gap-1">
          <PrefsSwitcher />
          {viewer ? (
            <>
              {(viewer.role === 'INSTRUCTOR' || viewer.role === 'ADMIN') && (
                <Button asChild variant="ghost" size="sm" className="hidden lg:inline-flex">
                  <Link href={viewer.role === 'ADMIN' ? '/admin' : '/studio'}>{viewer.role === 'ADMIN' ? t('nav.admin') : t('nav.studio')}</Link>
                </Button>
              )}
              <Button asChild variant="ghost" size="icon" className="relative" aria-label={`${t('nav.cart')} (${cartCount})`}>
                <Link href="/cart">
                  <ShoppingCart className="h-5 w-5" />
                  {cartCount > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{cartCount}</span>}
                </Link>
              </Button>
              <Button asChild variant="ghost" size="icon" className="relative" aria-label={`${t('nav.messages')}${chats.unread ? ` (${chats.unread})` : ''}`}>
                <Link href="/messages">
                  <MessageCircle className="h-5 w-5" />
                  {chats.unread > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{chats.unread}</span>}
                </Link>
              </Button>
              <NotificationsBell initialUnread={notes.unread} />
              <div className="ml-1"><UserMenu user={viewer} /></div>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm"><Link href="/login">{t('nav.signIn')}</Link></Button>
              <Button asChild size="sm"><Link href="/register">{t('nav.signUp')}</Link></Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
