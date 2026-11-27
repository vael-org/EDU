import { notFound } from 'next/navigation';
import type { PublicPortfolioDto } from '@edu/shared';
import { PortfolioView } from '@/components/portfolio-view';
import { Card } from '@/components/ui/card';
import { api, ApiError } from '@/lib/api';

async function load(slug: string) {
  try {
    return await api<PublicPortfolioDto>(`/instructors/${encodeURIComponent(slug)}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
}

export async function generateMetadata({ params }: { params: { slug: string } }) {
  const p = await load(params.slug);
  return { title: `${p.name} · Instructor`, description: p.headline };
}

/** Public instructor portfolio: only the fields the lecturer marked public, published at approval. */
export default async function InstructorPage({ params }: { params: { slug: string } }) {
  const p = await load(params.slug);
  return (
    <div className="container-page max-w-3xl py-10">
      <Card className="p-6 sm:p-8">
        <PortfolioView p={p} />
      </Card>
    </div>
  );
}
