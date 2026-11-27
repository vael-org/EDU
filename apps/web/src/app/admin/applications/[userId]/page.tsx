import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { AdminApplicationDetail, CategoryDto } from '@edu/shared';
import { api, ApiError } from '@/lib/api';
import { ApplicationReview } from './review';

export const metadata = { title: 'Application · Admin' };

export default async function AdminApplication({ params }: { params: { userId: string } }) {
  let detail: AdminApplicationDetail;
  try {
    detail = await api<AdminApplicationDetail>(`/admin/applications/${encodeURIComponent(params.userId)}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  const categories = await api<CategoryDto[]>('/categories');
  return (
    <div className="space-y-4">
      <Link href="/admin/applications" className="text-sm text-muted-foreground hover:text-foreground">← Applications</Link>
      <ApplicationReview initial={detail} categories={categories.map((c) => ({ id: c.id, name: c.nameEn }))} />
    </div>
  );
}
