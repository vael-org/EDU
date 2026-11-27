import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { SupportThreadDto } from '@edu/shared';
import { SupportThread } from '@/components/support-thread';
import { api, ApiError } from '@/lib/api';

export const metadata = { title: 'Support request · Admin' };

export default async function AdminSupportThread({ params }: { params: { id: string } }) {
  let thread: SupportThreadDto;
  try {
    thread = await api<SupportThreadDto>(`/admin/support/${encodeURIComponent(params.id)}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  const t = thread.ticket;
  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/admin/support" className="text-muted-foreground hover:text-foreground">← Support</Link>
        {t.category === 'PORTFOLIO_CHANGE' && t.instructor && <Link href={`/admin/applications/${t.instructor.id}`} className="text-primary hover:underline">Open their portfolio to apply the change →</Link>}
      </div>
      <SupportThread initial={thread} team />
    </div>
  );
}
