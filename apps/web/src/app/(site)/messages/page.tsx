import type { ConversationDto } from '@edu/shared';
import { api } from '@/lib/api';
import { getMe } from '@/lib/me';
import { ChatApp } from './chat-app';

export const metadata = { title: 'Messages' };

export default async function MessagesPage({ searchParams }: { searchParams: { c?: string } }) {
  await getMe();
  const conversations = await api<ConversationDto[]>('/chats');
  return (
    <div className="container-page py-6">
      <ChatApp initial={conversations} initialId={searchParams.c ?? null} />
    </div>
  );
}
