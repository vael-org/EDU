import { notFound } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import type { EditorCourse } from '../../types';
import { Builder } from './builder';

export const metadata = { title: 'Course builder · Studio' };

export default async function CourseBuilderPage({ params }: { params: { id: string } }) {
  try {
    const [course, categories] = await Promise.all([api<EditorCourse>(`/instructor/courses/${params.id}`), api<{ id: string; nameEn: string }[]>('/categories')]);
    return <Builder initial={course} categories={categories} />;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
}
