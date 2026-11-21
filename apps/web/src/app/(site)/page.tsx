import { ArrowRight, Award, BadgeCheck, Briefcase, Brain, Code2, CreditCard, Languages, Palette, PlayCircle, Sprout, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { CategoryDto, CourseCardDto, Paginated } from '@edu/shared';
import { CourseCard } from '@/components/course-card';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { getCurrency } from '@/lib/currency';
import { formatNumber } from '@/lib/format';
import { getLocale, getT } from '@/lib/i18n';

const ICONS: Record<string, LucideIcon> = { code: Code2, brain: Brain, palette: Palette, briefcase: Briefcase, languages: Languages, sprout: Sprout };

export default async function HomePage() {
  const t = getT();
  const locale = getLocale();
  const currency = getCurrency();
  const [popular, newest, free, categories] = await Promise.all([
    api<Paginated<CourseCardDto>>('/courses?sort=popular&pageSize=8'),
    api<Paginated<CourseCardDto>>('/courses?sort=newest&pageSize=4'),
    api<Paginated<CourseCardDto>>('/courses?price=free&pageSize=4'),
    api<CategoryDto[]>('/categories'),
  ]);
  const learners = popular.items.reduce((s, c) => s + c.enrollmentCount, 0);
  const instructors = new Set(popular.items.map((c) => c.instructor.id)).size;
  const card = (c: CourseCardDto) => <CourseCard key={c.id} course={c} currency={currency} freeLabel={t('catalog.free')} levelLabel={t(`levels.${c.level}`)} />;

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden border-b bg-gradient-to-b from-accent/70 via-background to-background">
        <div className="pointer-events-none absolute -right-40 -top-40 h-[480px] w-[480px] rounded-full bg-primary/10 blur-3xl" />
        <div className="container-page relative grid items-center gap-12 py-16 md:py-24 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border bg-background/80 px-3 py-1 text-xs font-medium text-accent-foreground shadow-sm">
              <BadgeCheck className="h-3.5 w-3.5" /> {t('home.eyebrow')}
            </span>
            <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">{t('home.heroTitle')}</h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">{t('home.heroSubtitle')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg"><Link href="/courses">{t('home.heroCta')} <ArrowRight className="h-4 w-4" /></Link></Button>
              <Button asChild size="lg" variant="outline"><Link href="/courses?price=free"><PlayCircle className="h-4 w-4" /> {t('home.heroSecondary')}</Link></Button>
            </div>
            <dl className="mt-10 flex flex-wrap gap-x-10 gap-y-4">
              {[
                [popular.total, t('home.statCourses')],
                [learners, t('home.statLearners')],
                [instructors, t('home.statInstructors')],
              ].map(([n, label]) => (
                <div key={String(label)}>
                  <dt className="sr-only">{label}</dt>
                  <dd className="text-3xl font-bold tabular-nums">{formatNumber(Number(n))}+</dd>
                  <p className="text-sm text-muted-foreground">{label}</p>
                </div>
              ))}
            </dl>
          </div>
          <div className="relative hidden lg:block">
            <div className="grid grid-cols-2 gap-4">
              {popular.items.slice(0, 4).map((c, i) => (
                <div key={c.id} className={i % 2 === 1 ? 'translate-y-8' : ''}>{card(c)}</div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="container-page py-14">
        <h2 className="text-2xl font-bold tracking-tight">{t('home.categories')}</h2>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {categories.map((c) => {
            const Icon = (c.icon && ICONS[c.icon]) || BadgeCheck;
            return (
              <Link key={c.id} href={`/courses?category=${c.slug}`} className="group rounded-xl border bg-card p-4 transition-all hover:border-primary/40 hover:shadow-md">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-accent-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon className="h-5 w-5" />
                </span>
                <p className="mt-3 font-semibold leading-tight">{locale === 'nl' ? c.nameNl || c.nameEn : c.nameEn}</p>
                <p className="text-xs text-muted-foreground">{t('catalog.results', { count: c.courseCount })}</p>
              </Link>
            );
          })}
        </div>
      </section>

      <CourseRow title={t('home.popular')} href="/courses?sort=popular" more={t('home.viewAll')}>{popular.items.map(card)}</CourseRow>

      {/* Value props */}
      <section className="border-y bg-secondary/40">
        <div className="container-page grid gap-8 py-14 md:grid-cols-3">
          {[
            [BadgeCheck, t('home.v1t'), t('home.v1b')],
            [CreditCard, t('home.v2t'), t('home.v2b')],
            [Award, t('home.v3t'), t('home.v3b')],
          ].map(([Icon, title, body]) => {
            const I = Icon as LucideIcon;
            return (
              <div key={String(title)} className="flex gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow"><I className="h-5 w-5" /></span>
                <div>
                  <h3 className="font-semibold">{String(title)}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{String(body)}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <CourseRow title={t('home.newest')} href="/courses?sort=newest" more={t('home.viewAll')}>{newest.items.map(card)}</CourseRow>
      <CourseRow title={t('home.freeCourses')} href="/courses?price=free" more={t('home.viewAll')}>{free.items.map(card)}</CourseRow>

      {/* Teach CTA */}
      <section className="container-page pt-6">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 px-8 py-12 text-white shadow-xl md:px-14">
          <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10" />
          <div className="relative max-w-2xl">
            <h2 className="text-3xl font-bold">{t('home.teachTitle')}</h2>
            <p className="mt-3 text-white/85">{t('home.teachBody')}</p>
            <Button asChild size="lg" className="mt-6 bg-white text-indigo-700 hover:bg-white/90"><Link href="/account#teach">{t('home.teachCta')}</Link></Button>
          </div>
        </div>
      </section>
    </>
  );
}

function CourseRow({ title, href, more, children }: { title: string; href: string; more: string; children: React.ReactNode }) {
  return (
    <section className="container-page py-12">
      <div className="mb-6 flex items-end justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
        <Link href={href} className="flex items-center gap-1 text-sm font-medium text-primary hover:underline">{more} <ArrowRight className="h-4 w-4" /></Link>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
    </section>
  );
}
