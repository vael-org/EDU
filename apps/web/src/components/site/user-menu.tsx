'use client';
import { Award, BookOpen, ClipboardCheck, LayoutDashboard, LogOut, MessageCircle, Receipt, Shield, UserCog } from 'lucide-react';
import Link from 'next/link';
import type { UserDto } from '@edu/shared';
import { logoutAction } from '@/app/actions';
import { Avatar } from '@/components/ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useT } from '../i18n-provider';

export function UserMenu({ user }: { user: UserDto }) {
  const t = useT();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Account menu">
        <Avatar name={user.name} src={user.avatarUrl} />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64">
        <DropdownMenuLabel className="flex items-center gap-3">
          <Avatar name={user.name} src={user.avatarUrl} className="h-10 w-10" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email ?? user.phone}</p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><Link href="/my-learning"><BookOpen className="h-4 w-4" />{t('nav.myLearning')}</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href="/messages"><MessageCircle className="h-4 w-4" />{t('nav.messages')}</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href="/certificates"><Award className="h-4 w-4" />{t('nav.certificates')}</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href="/orders"><Receipt className="h-4 w-4" />{t('nav.orders')}</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href="/account"><UserCog className="h-4 w-4" />{t('nav.profile')}</Link></DropdownMenuItem>
        {user.role === 'LEARNER' && (
          <DropdownMenuItem asChild>
            {user.instructorStatus
              ? <Link href="/teach/status"><ClipboardCheck className="h-4 w-4" />{t('nav.teachApplication')}</Link>
              : <Link href="/teach"><ClipboardCheck className="h-4 w-4" />{t('nav.teach')}</Link>}
          </DropdownMenuItem>
        )}
        {(user.role === 'INSTRUCTOR' || user.role === 'ADMIN') && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild><Link href="/studio"><LayoutDashboard className="h-4 w-4" />{t('nav.studio')}</Link></DropdownMenuItem>
          </>
        )}
        {user.role === 'ADMIN' && (
          <DropdownMenuItem asChild><Link href="/admin"><Shield className="h-4 w-4" />{t('nav.admin')}</Link></DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => logoutAction()} className="text-destructive focus:text-destructive">
          <LogOut className="h-4 w-4" />{t('auth.signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
