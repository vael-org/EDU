import { notFound, redirect } from 'next/navigation';
import type { CurriculumDto, LessonDto } from '@edu/shared';
import { api, ApiError } from '@/lib/api';
import { getMe } from '@/lib/me';
import { Player } from './player';

export default async function LessonPage({ params }: { params: { slug: string; lessonId: string } }) {
  const me = await getMe();
  let curriculum: CurriculumDto;
  let lesson: LessonDto;
  try {
    [curriculum, lesson] = await Promise.all([
      api<CurriculumDto>(`/learn/${encodeURIComponent(params.slug)}`),
      api<LessonDto>(`/lessons/${encodeURIComponent(params.lessonId)}`),
    ]);
  } catch (e) {
    if (e instanceof ApiError && e.code === 'NOT_ENROLLED') redirect(`/courses/${params.slug}`);
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  if (lesson.courseSlug !== curriculum.course.slug) notFound();
  return <Player curriculum={curriculum} lesson={lesson} watermark={me.email ?? me.phone ?? me.id} />;
}
