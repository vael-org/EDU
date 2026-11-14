import Link from 'next/link';
import type { ReactNode } from 'react';
import type { UserDto } from '@edu/shared';
import { Logo } from '@/components/logo';
import { PrefsSwitcher } from '@/components/site/prefs-switcher';
import { UserMenu } from '@/components/site/user-menu';
import { getCurrency } from '@/lib/currency';
import { ConsoleNav, type NavItem } from './console-nav';

export function ConsoleShell({ user, title, nav, children }: { user: UserDto; title: string; nav: NavItem[]; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-secondary/30">
      <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b bg-background px-4 lg:px-6">
        <Logo />
        <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">{title}</span>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/" className="hidden text-sm text-muted-foreground hover:text-foreground sm:block">← Site</Link>
          <PrefsSwitcher currency={getCurrency()} />
          <UserMenu user={user} />
        </div>
      </header>
      <div className="flex">
        <ConsoleNav items={nav} />
        <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
