import { Award, BadgeCheck, Check, ChevronDown, Clock, FileText, Globe2, HelpCircle, Infinity as InfinityIcon, Smartphone, Users, Video, type LucideIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Markdown from 'react-markdown';
import type { CourseDetailDto, Paginated, ReviewDto } from '@edu/shared';
import { MessageButton } from '@/components/message-instructor-button';
import { Price } from '@/components/price';
import { ReportButton } from '@/components/report-button';
import { RatingStars } from '@/components/rating-stars';
import { StatusBadge } from '@/components/status-badge';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '@/lib/api';
import { getCurrency } from '@/lib/currency';
import { formatDate, formatDuration, formatNumber } from '@/lib/format';
import { getLocale, getT } from '@/lib/i18n';
import { getViewer } from '@/lib/me';
import { CourseActions } from './course-actions';
import { PreviewButton } from './preview-button';
import { ReviewForm } from './review-form';

const LESSON_ICON: Record<string, LucideIcon> = { VIDEO: Video, ARTICLE: FileText, QUIZ: HelpCircle };

async function load(slug: string) {
  try {
    return await api<CourseDetailDto>(`/courses/${encodeURIComponent(slug)}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const c = await load(params.slug);
  return { title: c.title, description: c.subtitle ?? undefined };
}

export default async function CoursePage({ params }: { params: { slug: string } }) {
  const t = getT();
  const locale = getLocale();
  const currency = getCurrency();
  const [course, reviews, viewer] = await Promise.all([
    load(params.slug),
    api<Paginated<ReviewDto>>(`/courses/${encodeURIComponent(params.slug)}/reviews?pageSize=12`),
    getViewer(),
  ]);
  const lessons = course.sections.flatMap((s) => s.lessons);
  const videoSec = lessons.filter((l) => l.type === 'VIDEO').reduce((s, l) => s + l.durationSec, 0);
  const totalRatings = Object.values(course.ratingBreakdown).reduce((a, b) => a + b, 0);

  return (
    <div>
      {course.viewer.isOwner && course.status !== 'PUBLISHED' && (
        <div className="border-b bg-amber-50 py-2 text-center text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {t('course.ownerPreview')} <StatusBadge status={course.status} /> <Link className="ml-2 font-semibold underline" href={`/studio/courses/${course.id}`}>{t('course.editCourse')}</Link>
        </div>
      )}
      {/* Hero */}
      <section className="bg-zinc-950 text-white">
        <div className="container-page grid gap-10 py-12 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            {course.category && (
              <Link href={`/courses?category=${course.category.slug}`} className="text-sm font-medium text-indigo-300 hover:underline">
                {locale === 'nl' ? course.category.nameNl || course.category.nameEn : course.category.nameEn}
              </Link>
            )}
            <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{course.title}</h1>
            {course.subtitle && <p className="text-lg text-zinc-300">{course.subtitle}</p>}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              {course.ratingCount > 0 && (
                <span className="flex items-center gap-1.5">
                  <span className="font-bold text-amber-400">{course.ratingAvg.toFixed(1)}</span>
                  <RatingStars value={course.ratingAvg} />
                  <span className="text-zinc-400">({t('course.ratings', { count: formatNumber(course.ratingCount) })})</span>
                </span>
              )}
              <span className="flex items-center gap-1.5 text-zinc-300"><Users className="h-4 w-4" /> {t('course.students', { count: formatNumber(course.enrollmentCount) })}</span>
            </div>
            <p className="text-sm text-zinc-300">
              {t('course.instructor')}: <a href="#instructor" className="font-medium text-indigo-300 underline-offset-2 hover:underline">{course.instructor.name}</a>
            </p>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-zinc-400">
              <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" /> {t('course.lastUpdated', { date: formatDate(course.updatedAt, locale) })}</span>
              <span className="flex items-center gap-1.5"><Globe2 className="h-4 w-4" /> {t(`languages.${course.language}`)}</span>
              <span className="flex items-center gap-1.5"><BadgeCheck className="h-4 w-4" /> {t(`levels.${course.level}`)}</span>
            </div>
          </div>
        </div>
      </section>

      <div className="container-page grid gap-10 lg:grid-cols-[1fr_360px]">
        {/* Purchase card (sticky on desktop, overlaps the hero) */}
        <aside className="lg:col-start-2 lg:row-span-6 lg:row-start-1">
          <div className="overflow-hidden rounded-xl border bg-card shadow-xl lg:sticky lg:top-20 lg:-mt-64">
            <PreviewButton lessonId={course.previewLessonId} title={course.title} slug={course.slug} icon={course.category?.icon ?? null} thumbnailUrl={course.thumbnailUrl} />
            <div className="space-y-4 p-6">
              {!course.viewer.enrolled && <Price course={course} currency={currency} freeLabel={t('catalog.free')} className="text-3xl" />}
              <CourseActions course={course} signedIn={!!viewer} firstLessonId={lessons[0]?.id ?? null} />
              {course.viewer.enrolled && !course.isFree && <MessageButton instructorId={course.instructor.id} variant="outline" size="lg" className="w-full" />}
              <div className="space-y-2 pt-2 text-sm">
                <p className="font-semibold">{t('course.includes')}</p>
                {[
                  [Video, t('course.incVideo', { duration: formatDuration(videoSec) })],
                  [HelpCircle, t('course.incQuiz')],
                  [Smartphone, t('course.incMobile')],
                  [InfinityIcon, t('course.incLifetime')],
                  [Award, t('course.incCert')],
                ].map(([I, label]) => {
                  const Icon = I as LucideIcon;
                  return <p key={String(label)} className="flex items-center gap-2.5 text-muted-foreground"><Icon className="h-4 w-4 shrink-0" /> {String(label)}</p>;
                })}
              </div>
              {viewer && !course.viewer.isOwner && <div className="border-t pt-2"><ReportButton targetType="COURSE" targetId={course.id} className="-ml-2" /></div>}
            </div>
          </div>
        </aside>

        <div className="space-y-10 py-10 lg:col-start-1 lg:row-start-1">
          {/* What you'll learn */}
          {course.outcomes.length > 0 && (
            <section className="rounded-xl border p-6">
              <h2 className="text-xl font-bold">{t('course.whatYouLearn')}</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {course.outcomes.map((o) => (
                  <li key={o} className="flex gap-2.5 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {o}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Curriculum */}
          <section>
            <h2 className="text-xl font-bold">{t('course.content')}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t('course.contentMeta', {
                sections: t('course.sectionCount', { count: course.sections.length }),
                lessons: t('course.lessonCount', { count: lessons.length }),
                duration: formatDuration(course.totalDurationSec),
              })}
            </p>
            <div className="mt-4 divide-y overflow-hidden rounded-xl border">
              {course.sections.map((s, i) => (
                <details key={s.id} open={i === 0} className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 bg-secondary/50 px-5 py-4 hover:bg-secondary">
                    <span className="flex items-center gap-3 font-semibold">
                      <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" /> {s.title}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {s.lessons.length} · {formatDuration(s.lessons.reduce((a, l) => a + l.durationSec, 0))}
                    </span>
                  </summary>
                  <ul>
                    {s.lessons.map((l) => {
                      const Icon = LESSON_ICON[l.type] ?? FileText;
                      return (
                        <li key={l.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <span className="flex-1">{l.title}</span>
                          {l.isPreview && <span className="text-xs font-medium text-primary">{t('course.preview')}</span>}
                          <span className="w-12 text-right text-xs tabular-nums text-muted-foreground">{formatDuration(l.durationSec)}</span>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              ))}
            </div>
          </section>

          {course.requirements.length > 0 && (
            <section>
              <h2 className="text-xl font-bold">{t('course.requirements')}</h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">{course.requirements.map((r) => <li key={r}>{r}</li>)}</ul>
            </section>
          )}

          <section>
            <h2 className="text-xl font-bold">{t('course.description')}</h2>
            <div className="prose-lesson mt-3 text-sm"><Markdown>{course.description}</Markdown></div>
          </section>

          {/* Instructor */}
          <section id="instructor" className="scroll-mt-24">
            <h2 className="text-xl font-bold">{t('course.instructor')}</h2>
            <div className="mt-4 flex gap-4">
              <Avatar name={course.instructor.name} src={course.instructor.avatarUrl} className="h-20 w-20 text-xl" />
              <div className="space-y-1">
                <p className="text-lg font-semibold">{course.instructor.name}</p>
                {course.instructorProfile.headline && <p className="text-sm text-muted-foreground">{course.instructorProfile.headline}</p>}
                <p className="flex gap-4 pt-1 text-sm text-muted-foreground">
                  <span>{t('course.students', { count: formatNumber(course.instructorProfile.studentCount) })}</span>
                  <span>{t('course.courses', { count: course.instructorProfile.courseCount })}</span>
                </p>
              </div>
            </div>
            {course.instructorProfile.bio && <p className="mt-4 text-sm leading-relaxed">{course.instructorProfile.bio}</p>}
          </section>

          {/* Reviews */}
          <section>
            <h2 className="text-xl font-bold">{t('course.reviews')}</h2>
            {totalRatings > 0 && (
              <div className="mt-4 grid gap-6 rounded-xl border p-6 sm:grid-cols-[160px_1fr]">
                <div className="text-center">
                  <p className="text-5xl font-bold text-amber-600 dark:text-amber-400">{course.ratingAvg.toFixed(1)}</p>
                  <RatingStars value={course.ratingAvg} size={18} className="mt-2" />
                  <p className="mt-1 text-xs text-muted-foreground">{t('course.ratings', { count: course.ratingCount })}</p>
                </div>
                <div className="space-y-1.5">
                  {(['5', '4', '3', '2', '1'] as const).map((k) => {
                    const n = course.ratingBreakdown[k];
                    const pct = totalRatings ? Math.round((n / totalRatings) * 100) : 0;
                    return (
                      <div key={k} className="flex items-center gap-3 text-sm">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary" role="img" aria-label={`${k} stars: ${pct}%`}>
                          <div className="h-full rounded-full bg-amber-500" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="w-12 text-xs">{k} ★</span>
                        <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{pct}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {course.viewer.enrolled && <div className="mt-4"><ReviewForm courseId={course.id} initial={course.viewer.myReview} /></div>}
            {reviews.items.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">{t('course.noReviews')}</p>
            ) : (
              <div className="mt-6 grid gap-6 sm:grid-cols-2">
                {reviews.items.map((r) => (
                  <article key={r.id} className="space-y-2 border-t pt-5">
                    <div className="flex items-center gap-3">
                      <Avatar name={r.user.name} src={r.user.avatarUrl} />
                      <div>
                        <p className="text-sm font-semibold">{r.user.name}</p>
                        <div className="flex items-center gap-2"><RatingStars value={r.rating} size={12} /><span className="text-xs text-muted-foreground">{formatDate(r.createdAt, locale)}</span></div>
                      </div>
                      {viewer && viewer.id !== r.user.id && <ReportButton targetType="REVIEW" targetId={r.id} iconOnly className="ml-auto h-8 w-8" />}
                    </div>
                    {r.body && <p className="text-sm leading-relaxed">{r.body}</p>}
                  </article>
                ))}
              </div>
            )}
          </section>
          {!viewer && (
            <Button asChild variant="outline"><Link href={`/login?next=/courses/${course.slug}`}>{t('course.signInToBuy')}</Link></Button>
          )}
        </div>
      </div>
    </div>
  );
}
