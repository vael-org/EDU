'use client';
import { Loader2, PlayCircle, ShoppingCart } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import type { CourseDetailDto } from '@edu/shared';
import { Button } from '@/components/ui/button';
import { useT } from '@/components/i18n-provider';
import { ClientApiError, clientApi } from '@/lib/client-api';

export function CourseActions({ course, signedIn, firstLessonId }: { course: CourseDetailDto; signedIn: boolean; firstLessonId: string | null }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const learnHref = `/learn/${course.slug}${firstLessonId ? `/${firstLessonId}` : ''}`;

  // `busy` disables the buttons only after React re-renders; a double click is faster than that.
  const running = useRef(false);

  const run = async (key: string, fn: () => Promise<void>) => {
    if (!signedIn) {
      router.push(`/login?next=/courses/${course.slug}`);
      return;
    }
    if (running.current) return;
    running.current = true;
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast.error(t(`errors.${e instanceof ClientApiError ? e.code : 'INTERNAL_ERROR'}`));
    } finally {
      running.current = false;
      setBusy(null);
    }
  };

  if (course.viewer.enrolled || course.viewer.isOwner) {
    return (
      <Button size="lg" className="w-full" onClick={() => router.push(learnHref)}>
        <PlayCircle className="h-5 w-5" /> {course.viewer.enrolled ? t('course.continueLearning') : t('course.previewCourse')}
      </Button>
    );
  }

  if (course.isFree) {
    return (
      <Button
        size="lg"
        className="w-full"
        disabled={!!busy}
        onClick={() =>
          run('enroll', async () => {
            await clientApi(`/courses/${course.id}/enroll`, { method: 'POST' });
            toast.success(t('course.enrolledToast'));
            router.push(learnHref);
            router.refresh();
          })
        }
      >
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <PlayCircle className="h-5 w-5" />} {t('course.enrollFree')}
      </Button>
    );
  }

  return (
    <div className="space-y-2">
      {course.viewer.inCart ? (
        <Button size="lg" className="w-full" onClick={() => router.push('/cart')}>
          <ShoppingCart className="h-5 w-5" /> {t('course.goToCart')}
        </Button>
      ) : (
        <Button
          size="lg"
          className="w-full"
          disabled={!!busy}
          onClick={() =>
            run('cart', async () => {
              await clientApi('/cart', { method: 'POST', json: { courseId: course.id } });
              toast.success(t('course.addedToCart'));
              router.refresh();
            })
          }
        >
          {busy === 'cart' ? <Loader2 className="h-5 w-5 animate-spin" /> : <ShoppingCart className="h-5 w-5" />} {t('course.addToCart')}
        </Button>
      )}
      <Button
        size="lg"
        variant="outline"
        className="w-full"
        disabled={!!busy}
        onClick={() =>
          run('buy', async () => {
            if (!course.viewer.inCart) await clientApi('/cart', { method: 'POST', json: { courseId: course.id } });
            router.push(`/cart?checkout=${course.id}`);
          })
        }
      >
        {busy === 'buy' && <Loader2 className="h-4 w-4 animate-spin" />} {t('course.buyNow')}
      </Button>
    </div>
  );
}
