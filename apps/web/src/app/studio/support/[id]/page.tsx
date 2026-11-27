import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { SupportThreadDto } from '@edu/shared';
import { SupportThread } from '@/components/support-thread';
import { api, ApiError } from '@/lib/api';
import { requireRole } from '@/lib/me';

export const metadata = { title: 'Support request · Studio' };

export default async function StudioSupportThread({ params }: { params: { id: string } }) {
  await requireRole('INSTRUCTOR');
  let thread: SupportThreadDto;
  try {
    thread = await api<SupportThreadDto>(`/support/${encodeURIComponent(params.id)}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  const back = thread.ticket.category === 'PORTFOLIO_CHANGE' ? ['/studio/portfolio', 'My portfolio'] : ['/studio/support', 'Support'];
  return (
    <div className="max-w-3xl space-y-4">
      <Link href={back[0]!} className="text-sm text-muted-foreground hover:text-foreground">← {back[1]}</Link>
      <SupportThread initial={thread} team={false} />
    </div>
  );
}
