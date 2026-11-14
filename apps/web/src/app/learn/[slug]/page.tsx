import { redirect } from 'next/navigation';
import type { CurriculumDto } from '@edu/shared';
import { api } from '@/lib/api';

/** /learn/:slug → resume where the learner left off (or the first lesson). */
export default async function LearnIndex({ params }: { params: { slug: string } }) {
  const c = await api<CurriculumDto>(`/learn/${encodeURIComponent(params.slug)}`);
  const lessons = c.sections.flatMap((s) => s.lessons);
  const target = c.lastLessonId ?? lessons.find((l) => !l.completed)?.id ?? lessons[0]?.id;
  redirect(target ? `/learn/${params.slug}/${target}` : `/courses/${params.slug}`);
}
