import Link from 'next/link';
import { Logo } from '@/components/logo';
import { getLocale, getT } from '@/lib/i18n';

const FOOTER_CATEGORIES = [
  { slug: 'programming', en: 'Programming', nl: 'Programmeren' },
  { slug: 'data-science', en: 'Data Science & AI', nl: 'Data science & AI' },
  { slug: 'languages', en: 'Languages', nl: 'Talen' },
] as const;

export function SiteFooter() {
  const t = getT();
  const locale = getLocale();
  return (
    <footer className="no-print mt-24 border-t bg-secondary/40">
      <div className="container-page grid gap-10 py-12 md:grid-cols-4">
        <div className="space-y-3 md:col-span-2">
          <Logo />
          <p className="max-w-sm text-sm text-muted-foreground">{t('home.heroSubtitle')}</p>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold">{t('nav.browse')}</p>
          {FOOTER_CATEGORIES.map((c) => (
            <Link key={c.slug} href={`/courses?category=${c.slug}`} className="block text-muted-foreground hover:text-foreground">{c[locale]}</Link>
          ))}
          <Link href="/courses?price=free" className="block text-muted-foreground hover:text-foreground">{t('home.freeCourses')}</Link>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold">EDU</p>
          <Link href="/studio" className="block text-muted-foreground hover:text-foreground">{t('nav.teach')}</Link>
          <Link href="/my-learning" className="block text-muted-foreground hover:text-foreground">{t('nav.myLearning')}</Link>
          <Link href="/certificates" className="block text-muted-foreground hover:text-foreground">{t('nav.certificates')}</Link>
        </div>
      </div>
      <div className="border-t py-6 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} EDU Learning · Demo build</div>
    </footer>
  );
}
