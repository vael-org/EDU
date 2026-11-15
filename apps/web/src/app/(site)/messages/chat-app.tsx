'use client';
import { ArrowLeft, Lock, MessageCircle, Send } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { ConversationDto, MessageDto } from '@edu/shared';
import { EmptyState } from '@/components/empty-state';
import { ReportButton } from '@/components/report-button';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useT } from '@/components/i18n-provider';
import { ClientApiError, clientApi } from '@/lib/client-api';
import { cn } from '@/lib/utils';

const THREAD_POLL_MS = 4000;
const LIST_POLL_MS = 15000;

const clock = (iso: string) => {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return today ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
};

export function ChatApp({ initial, initialId }: { initial: ConversationDto[]; initialId: string | null }) {
  const t = useT();
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [activeId, setActiveId] = useState<string | null>(initialId ?? null);
  const active = list.find((c) => c.id === activeId) ?? null;

  const refreshList = useCallback(async () => {
    const next = await clientApi<ConversationDto[]>('/chats').catch(() => null);
    if (next) setList(next);
  }, []);

  useEffect(() => {
    const id = setInterval(refreshList, LIST_POLL_MS);
    return () => clearInterval(id);
  }, [refreshList]);

  const open = (id: string) => {
    setActiveId(id);
    router.replace(`/messages?c=${id}`, { scroll: false });
    setList((l) => l.map((c) => (c.id === id ? { ...c, unread: 0 } : c)));
  };

  if (list.length === 0) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <h1 className="mb-6 text-3xl font-bold tracking-tight">{t('chat.title')}</h1>
        <EmptyState icon={MessageCircle} title={t('chat.empty')} body={t('chat.emptyBody')} action={<Button asChild><Link href="/courses">{t('cart.browse')}</Link></Button>} />
      </div>
    );
  }

  return (
    <Card className="grid h-[calc(100vh-8.5rem)] min-h-[520px] overflow-hidden md:grid-cols-[320px_1fr]">
      <aside className={cn('flex min-h-0 flex-col border-r', active && 'hidden md:flex')} aria-label={t('chat.title')}>
        <h1 className="border-b px-5 py-4 text-lg font-semibold">{t('chat.title')}</h1>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {list.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => open(c.id)} aria-current={c.id === activeId ? 'true' : undefined}
                className={cn('flex w-full gap-3 border-b px-4 py-3 text-left transition-colors hover:bg-secondary/60', c.id === activeId && 'bg-accent/60')}>
                <Avatar name={c.with.name} src={c.with.avatarUrl} className="h-10 w-10" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className={cn('truncate text-sm', c.unread ? 'font-semibold' : 'font-medium')}>{c.with.name}</span>
                    {c.myRole === 'learner' && <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">{t('player.instructorBadge')}</Badge>}
                    {c.lastMessage && <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{clock(c.lastMessage.createdAt)}</span>}
                  </span>
                  <span className="mt-0.5 flex items-center gap-2">
                    <span className={cn('truncate text-xs', c.unread ? 'text-foreground' : 'text-muted-foreground')}>
                      {c.lastMessage ? `${c.lastMessage.fromMe ? `${t('chat.you')}: ` : ''}${c.lastMessage.body}` : c.courses.map((x) => x.title).join(', ')}
                    </span>
                    {c.unread > 0 && <span className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">{c.unread}</span>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <section className={cn('flex min-h-0 flex-col', !active && 'hidden md:flex')}>
        {active ? (
          <Thread key={active.id} convo={active} onBack={() => setActiveId(null)} onSent={refreshList} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
            <MessageCircle className="h-10 w-10" />
            <p className="text-sm">{t('chat.pick')}</p>
          </div>
        )}
      </section>
    </Card>
  );
}

function Thread({ convo, onBack, onSent }: { convo: ConversationDto; onBack: () => void; onSent: () => void }) {
  const t = useT();
  const [messages, setMessages] = useState<MessageDto[] | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const lastAt = useRef<string | undefined>(undefined);

  const load = useCallback(async (initial = false) => {
    const q = !initial && lastAt.current ? `?after=${encodeURIComponent(lastAt.current)}` : '';
    const rows = await clientApi<MessageDto[]>(`/chats/${convo.id}/messages${q}`).catch(() => null);
    if (!rows) return;
    if (rows.length) lastAt.current = rows.at(-1)!.createdAt;
    setMessages((m) => (initial || !m ? rows : [...m, ...rows.filter((r) => !m.some((x) => x.id === r.id))]));
  }, [convo.id]);

  useEffect(() => {
    void load(true);
    const id = setInterval(() => void load(), THREAD_POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' });
  }, [messages?.length]);

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setSending(true);
    try {
      const m = await clientApi<MessageDto>(`/chats/${convo.id}/messages`, { method: 'POST', json: { body } });
      lastAt.current = m.createdAt;
      setMessages((list) => [...(list ?? []), m]);
      setDraft('');
      onSent();
    } catch (e) {
      toast.error(t(`errors.${e instanceof ClientApiError ? e.code : 'INTERNAL_ERROR'}`));
    } finally {
      setSending(false);
    }
  };

  const lastMine = messages ? [...messages].reverse().find((m) => m.fromMe) : undefined;

  return (
    <>
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onBack} aria-label={t('common.back')}><ArrowLeft className="h-4 w-4" /></Button>
        <Avatar name={convo.with.name} src={convo.with.avatarUrl} className="h-10 w-10" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{convo.with.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {t('chat.courses', { list: '' })}
            {convo.courses.map((c, i) => <span key={c.slug}>{i > 0 && ', '}<Link href={`/courses/${c.slug}`} className="hover:underline">{c.title}</Link></span>)}
          </p>
        </div>
        <ReportButton targetType="USER" targetId={convo.with.id} label={t('report.reportUser')} iconOnly />
      </header>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-secondary/30 px-4 py-5" aria-live="polite">
        {messages === null && <p className="text-center text-sm text-muted-foreground">{t('common.loading')}</p>}
        {messages?.map((m) => (
          <div key={m.id} className={cn('group flex items-end gap-2', m.fromMe ? 'justify-end' : 'justify-start')}>
            {!m.fromMe && !m.hidden && (
              <span className="order-last opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                <ReportButton targetType="MESSAGE" targetId={m.id} label={t('report.reportMessage')} iconOnly className="h-7 w-7" />
              </span>
            )}
            <div className={cn('max-w-[75%] rounded-2xl px-4 py-2 text-sm shadow-sm', m.fromMe ? 'rounded-br-md bg-primary text-primary-foreground' : 'rounded-bl-md bg-card', m.hidden && 'italic opacity-70')}>
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <p className={cn('mt-1 text-right text-[10px]', m.fromMe ? 'text-primary-foreground/70' : 'text-muted-foreground')}>
                {clock(m.createdAt)}{m.id === lastMine?.id && m.readAt ? ` · ${t('chat.seen')}` : ''}
              </p>
            </div>
          </div>
        ))}
        <div ref={bottom} />
      </div>

      {convo.canSend ? (
        <form className="flex items-end gap-2 border-t p-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder={t('chat.placeholder')}
            aria-label={t('chat.placeholder')}
            className="max-h-40 min-h-[44px] flex-1 resize-none rounded-xl border border-input bg-background px-4 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <Button type="submit" size="icon" className="h-11 w-11 rounded-xl" disabled={sending || !draft.trim()} aria-label={t('chat.send')}><Send className="h-4 w-4" /></Button>
        </form>
      ) : (
        <p className="flex items-center justify-center gap-2 border-t p-4 text-sm text-muted-foreground"><Lock className="h-4 w-4" /> {t('chat.locked')}</p>
      )}
    </>
  );
}
