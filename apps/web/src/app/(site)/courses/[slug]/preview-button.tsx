'use client';
import { PlayCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { LessonDto } from '@edu/shared';
import { CourseCover } from '@/components/course-cover';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useT } from '@/components/i18n-provider';
import { VideoPlayer } from '@/components/video-player';
import { clientApi } from '@/lib/client-api';

export function PreviewButton({ lessonId, title, slug, icon, thumbnailUrl }: { lessonId: string | null; title: string; slug: string; icon: string | null; thumbnailUrl: string | null }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [lesson, setLesson] = useState<LessonDto | null>(null);

  useEffect(() => {
    if (open && lessonId && !lesson) void clientApi<LessonDto>(`/lessons/${lessonId}`).then(setLesson).catch(() => undefined);
  }, [open, lessonId, lesson]);

  const cover = <CourseCover title={title} slug={slug} icon={icon} src={thumbnailUrl} size="sm" />;
  if (!lessonId) return cover;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="group relative block w-full overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {cover}
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/30 text-white transition-colors group-hover:bg-black/45">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-zinc-900 shadow-lg transition-transform group-hover:scale-105">
            <PlayCircle className="h-9 w-9" />
          </span>
          <span className="text-sm font-semibold">{t('course.previewCourse')}</span>
        </span>
      </DialogTrigger>
      <DialogContent className="max-w-3xl bg-zinc-950 text-white">
        <DialogTitle className="text-white">{title}</DialogTitle>
        <DialogDescription className="text-zinc-400">{lesson?.title ?? t('common.loading')}</DialogDescription>
        {lesson?.video && <VideoPlayer src={lesson.video.url} subtitles={lesson.video.subtitles} autoPlay labels={{ speed: t('player.speed'), subtitles: t('player.subtitles'), off: t('player.off') }} />}
      </DialogContent>
    </Dialog>
  );
}
