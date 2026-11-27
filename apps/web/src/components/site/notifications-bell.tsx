'use client';
import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { NotificationDto } from '@edu/shared';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { clientApi } from '@/lib/client-api';
import { useT } from '../i18n-provider';

/** Where a notification leads (only the kinds that have a page of their own). */
function linkFor(n: NotificationDto): string | null {
  if (n.type === 'INSTRUCTOR_APPLICATION') return '/teach/status';
  if (n.type === 'SUPPORT' && typeof n.data?.ticketId === 'string') return `/studio/support/${n.data.ticketId}`;
  return null;
}

function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
}

export function NotificationsBell({ initialUnread }: { initialUnread: number }) {
  const t = useT();
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<NotificationDto[] | null>(null);

  const load = async (open: boolean) => {
    if (!open) return;
    const res = await clientApi<{ items: NotificationDto[]; unread: number }>('/me/notifications').catch(() => null);
    if (res) {
      setItems(res.items);
      if (res.unread > 0) {
        await clientApi('/me/notifications/read-all', { method: 'POST' }).catch(() => undefined);
        setUnread(0);
      }
    }
  };

  return (
    <DropdownMenu onOpenChange={load}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`${t('nav.notifications')}${unread ? ` (${unread})` : ''}`}>
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{unread}</span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-80 p-0">
        <div className="border-b px-4 py-3 text-sm font-semibold">{t('nav.notifications')}</div>
        <div className="max-h-96 overflow-y-auto">
          {items === null ? (
            <p className="p-4 text-sm text-muted-foreground">{t('common.loading')}</p>
          ) : items.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">{t('nav.noNotifications')}</p>
          ) : (
            items.map((n) => {
              const href = linkFor(n);
              const body = (
                <>
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? 'bg-transparent' : 'bg-primary'}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{n.title}</p>
                    <p className="line-clamp-2 text-xs text-muted-foreground">{n.body}</p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(n.createdAt)}</span>
                </>
              );
              return href ? (
                <DropdownMenuItem key={n.id} asChild className="flex cursor-pointer items-start gap-3 rounded-none border-b px-4 py-3 last:border-0">
                  <Link href={href}>{body}</Link>
                </DropdownMenuItem>
              ) : (
                <div key={n.id} className="flex gap-3 border-b px-4 py-3 last:border-0">{body}</div>
              );
            })
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
