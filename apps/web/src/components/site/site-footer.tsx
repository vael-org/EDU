import Link from 'next/link';
import { Logo } from '@/components/logo';
import { getT } from '@/lib/i18n';

export function SiteFooter() {
  const t = getT();
  return (
    <footer className="no-print mt-24 border-t bg-secondary/40">
      <div className="container-page grid gap-10 py-12 md:grid-cols-4">
        <div className="space-y-3 md:col-span-2">
          <Logo />
          <p className="max-w-sm text-sm text-muted-foreground">{t('home.heroSubtitle')}</p>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold">{t('nav.browse')}</p>
          <Link href="/courses?category=programming" className="block text-muted-foreground hover:text-foreground">Programming</Link>
          <Link href="/courses?category=data-science" className="block text-muted-foreground hover:text-foreground">Data Science & AI</Link>
          <Link href="/courses?category=languages" className="block text-muted-foreground hover:text-foreground">Languages</Link>
          <Link href="/courses?price=free" className="block text-muted-foreground hover:text-foreground">{t('home.freeCourses')}</Link>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold">EDU</p>
          <Link href="/studio" className="block text-muted-foreground hover:text-foreground">{t('nav.teach')}</Link>
          <Link href="/my-learning" className="block text-muted-foreground hover:text-foreground">{t('nav.myLearning')}</Link>
          <Link href="/certificates" className="block text-muted-foreground hover:text-foreground">{t('nav.certificates')}</Link>
        </div>
      </div>
      <div className="border-t py-6 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} EDU Learning · Yangon · Demo build</div>
    </footer>
  );
}
