import { SearchX, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import type { CategoryDto, CourseCardDto, Paginated } from '@edu/shared';
import { CourseCard } from '@/components/course-card';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { getCurrency } from '@/lib/currency';
import { getLocale, getT } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { SortSelect } from './sort-select';

export const metadata = { title: 'Courses' };

type SP = Record<string, string | undefined>;
const KEYS = ['q', 'category', 'level', 'language', 'price', 'minRating', 'sort', 'page'] as const;

export default async function CatalogPage({ searchParams }: { searchParams: SP }) {
  const t = getT();
  const locale = getLocale();
  const currency = getCurrency();
  const qs = new URLSearchParams({ pageSize: '12' });
  for (const k of KEYS) if (searchParams[k]) qs.set(k, searchParams[k]!);
  const [data, categories] = await Promise.all([api<Paginated<CourseCardDto>>(`/courses?${qs}`), api<CategoryDto[]>('/categories')]);
  const page = data.page;
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));

  const href = (patch: SP) => {
    const next = new URLSearchParams();
    for (const k of KEYS) {
      const v = k in patch ? patch[k] : searchParams[k];
      if (v) next.set(k, v);
    }
    if (!('page' in patch)) next.delete('page');
    const s = next.toString();
    return s ? `/courses?${s}` : '/courses';
  };
  const active = (k: string, v?: string) => (searchParams[k] ?? undefined) === v;
  const activeCategory = categories.find((c) => c.slug === searchParams.category);
  const filtersOn = KEYS.some((k) => k !== 'sort' && k !== 'page' && searchParams[k]);

  const Group = ({ title, k, options }: { title: string; k: string; options: [string | undefined, string][] }) => (
    <fieldset className="space-y-1">
      <legend className="mb-2 text-sm font-semibold">{title}</legend>
      {options.map(([v, label]) => (
        <Link
          key={label}
          href={href({ [k]: v })}
          className={cn('flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition-colors', active(k, v) ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground')}
          aria-current={active(k, v) ? 'true' : undefined}
        >
          {label}
        </Link>
      ))}
    </fieldset>
  );

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            {searchParams.q ? `“${searchParams.q}”` : activeCategory ? (locale === 'nl' ? activeCategory.nameNl || activeCategory.nameEn : activeCategory.nameEn) : t('catalog.title')}
          </h1>
          <p className="mt-1 text-muted-foreground">{t('catalog.results', { count: data.total })}</p>
        </div>
        <SortSelect
          label={t('catalog.sort')}
          value={searchParams.sort ?? 'popular'}
          options={[
            ['popular', t('catalog.sortPopular')],
            ['rating', t('catalog.sortRating')],
            ['newest', t('catalog.sortNewest')],
            ['price_asc', t('catalog.sortPriceAsc')],
            ['price_desc', t('catalog.sortPriceDesc')],
          ]}
        />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[240px_1fr]">
        <aside className="space-y-6" aria-label="Filters">
          <div className="flex items-center gap-2 text-sm font-semibold lg:hidden"><SlidersHorizontal className="h-4 w-4" /> Filters</div>
          <Group title={t('catalog.category')} k="category" options={[[undefined, t('catalog.any')], ...categories.map((c) => [c.slug, locale === 'nl' ? c.nameNl || c.nameEn : c.nameEn] as [string, string])]} />
          <Group title={t('catalog.rating')} k="minRating" options={[[undefined, t('catalog.any')], ['4.5', `★ ${t('catalog.ratingUp', { n: '4.5' })}`], ['4', `★ ${t('catalog.ratingUp', { n: '4.0' })}`]]} />
          <Group title={t('catalog.level')} k="level" options={[[undefined, t('catalog.any')], ...(['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'ALL_LEVELS'] as const).map((l) => [l, t(`levels.${l}`)] as [string, string])]} />
          <Group title={t('catalog.language')} k="language" options={[[undefined, t('catalog.any')], ['NL', t('languages.NL')], ['EN', t('languages.EN')]]} />
          <Group title={t('catalog.price')} k="price" options={[[undefined, t('catalog.any')], ['free', t('catalog.free')], ['paid', t('catalog.paid')]]} />
          {filtersOn && <Button asChild variant="outline" size="sm" className="w-full"><Link href="/courses">{t('catalog.clear')}</Link></Button>}
        </aside>

        <section aria-live="polite">
          {data.items.length === 0 ? (
            <EmptyState icon={SearchX} title={t('catalog.noResults')} body={t('catalog.noResultsBody')} action={<Button asChild variant="outline"><Link href="/courses">{t('catalog.clear')}</Link></Button>} />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {data.items.map((c) => (
                <CourseCard key={c.id} course={c} currency={currency} freeLabel={t('catalog.free')} levelLabel={t(`levels.${c.level}`)} />
              ))}
            </div>
          )}
          {pages > 1 && (
            <nav className="mt-10 flex items-center justify-center gap-2" aria-label="Pagination">
              {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
                <Button key={p} asChild size="sm" variant={p === page ? 'default' : 'outline'} aria-current={p === page ? 'page' : undefined}>
                  <Link href={href({ page: String(p) })}>{p}</Link>
                </Button>
              ))}
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
