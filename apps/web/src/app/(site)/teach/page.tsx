import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { CategoryDto, MyApplicationDto } from '@edu/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api';
import { getMe } from '@/lib/me';
import { ApplicationForm } from './application-form';

export const metadata = { title: 'Teach on EDU' };

/** "Teach on EDU": the instructor application, filled in like a portfolio. Studio opens after approval. */
export default async function TeachPage() {
  const me = await getMe();
  if (me.role !== 'LEARNER') {
    return (
      <div className="container-page max-w-2xl py-16">
        <Card className="p-8 text-center">
          <h1 className="text-2xl font-bold">You can already teach on EDU</h1>
          <p className="mt-2 text-muted-foreground">Your account has Studio access. Your portfolio and support requests are in Studio.</p>
          <div className="mt-6 flex justify-center gap-3">
            <Button asChild><Link href="/studio">Open Studio</Link></Button>
            {me.role === 'INSTRUCTOR' && <Button asChild variant="outline"><Link href="/studio/portfolio">My portfolio</Link></Button>}
            {me.role === 'INSTRUCTOR' && <Button asChild variant="outline"><Link href="/teach/status">Application status</Link></Button>}
          </div>
        </Card>
      </div>
    );
  }
  const [application, categories] = await Promise.all([api<MyApplicationDto>('/me/instructor-application'), api<CategoryDto[]>('/categories')]);
  // Locked while it's reviewed: the status page shows where it stands.
  if (application.status === 'PENDING') redirect('/teach/status');
  return (
    <div className="container-page py-8">
      <ApplicationForm initial={application} categories={categories.map((c) => ({ id: c.id, name: c.nameEn }))} accountEmail={me.email} />
    </div>
  );
}
