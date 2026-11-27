'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { BookOpen, CreditCard, Flag, GraduationCap, LayoutDashboard, LifeBuoy, MessageCircle, ShieldCheck, UserCheck, UserSquare, Users, type LucideIcon } from 'lucide-react';

const ICONS = { BookOpen, CreditCard, Flag, GraduationCap, LayoutDashboard, LifeBuoy, MessageCircle, ShieldCheck, UserCheck, UserSquare, Users } satisfies Record<string, LucideIcon>;

export interface NavItem {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
  badge?: number;
  exact?: boolean;
}

export function ConsoleNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="sticky top-16 hidden h-[calc(100vh-4rem)] w-60 shrink-0 border-r bg-background p-3 md:block" aria-label="Console">
      <ul className="space-y-1">
        {items.map((i) => {
          const Icon = ICONS[i.icon];
          const active = i.exact ? path === i.href : path === i.href || path.startsWith(`${i.href}/`);
          return (
            <li key={i.href}>
              <Link href={i.href} aria-current={active ? 'page' : undefined}
                className={cn('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors', active ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground')}>
                <Icon className="h-4 w-4" />
                <span className="flex-1">{i.label}</span>
                {!!i.badge && <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">{i.badge}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
