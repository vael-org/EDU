import Link from 'next/link';
import type { PublicPortfolioDto } from '@edu/shared';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';

const TEACH: Record<string, string> = { NL: 'Teaches in Dutch', EN: 'Teaches in English', NL_EN: 'Teaches in Dutch and English' };
const SPOKEN: Record<string, string> = { NL: 'Dutch', EN: 'English', OTHER: 'Other' };

/** An instructor's public portfolio: the public page, Studio's "My portfolio" and the admin review all show this. */
export function PortfolioView({ p, courseLinks = true }: { p: PublicPortfolioDto; courseLinks?: boolean }) {
  const facts = [
    p.category?.name,
    p.years !== null ? `${p.years} year${p.years === 1 ? '' : 's'} of experience` : null,
    p.teachLanguage ? TEACH[p.teachLanguage] : null,
    p.languages.length ? `Speaks ${p.languages.map((l) => SPOKEN[l] ?? l).join(', ')}` : null,
  ].filter(Boolean);
  return (
    <article className="space-y-6">
      <header className="flex flex-wrap items-center gap-4">
        <Avatar name={p.name} src={p.photoUrl} className="h-20 w-20 text-xl" />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{p.name}</h1>
          <p className="text-muted-foreground">{p.headline}</p>
          {facts.length > 0 && <p className="mt-1 text-sm text-muted-foreground">{facts.join(' · ')}</p>}
        </div>
      </header>
      {p.bio && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">About</h2>
          <p className="whitespace-pre-line leading-relaxed">{p.bio}</p>
        </section>
      )}
      {p.expertise.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Expertise</h2>
          <div className="flex flex-wrap gap-2">{p.expertise.map((x) => <Badge key={x} variant="secondary">{x}</Badge>)}</div>
        </section>
      )}
      {(p.currentRole || p.experience.length > 0) && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Experience</h2>
          <ol className="space-y-2">
            {p.currentRole && <li className="font-medium">{p.currentRole} <span className="text-sm font-normal text-muted-foreground">· now</span></li>}
            {p.experience.filter((x) => x.role).map((x, i) => (
              <li key={i}><span className="font-medium">{x.role}</span><span className="text-sm text-muted-foreground"> · {[x.organisation, x.period].filter(Boolean).join(' · ')}</span></li>
            ))}
          </ol>
        </section>
      )}
      {(p.degree || p.certifications.length > 0) && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Education and certifications</h2>
          <ul className="list-inside list-disc space-y-1">
            {p.degree && <li>{[p.degree, p.institution].filter(Boolean).join(', ')}</li>}
            {p.certifications.map((c) => <li key={c}>{c}</li>)}
          </ul>
        </section>
      )}
      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Courses</h2>
        {p.courses.length ? (
          <ul className="space-y-1">
            {p.courses.map((c) => <li key={c.slug}>{courseLinks ? <Link className="text-primary hover:underline" href={`/courses/${c.slug}`}>{c.title}</Link> : c.title}</li>)}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No published courses yet.</p>
        )}
      </section>
      {(p.links.length > 0 || p.portfolioFileUrl) && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Links</h2>
          <ul className="space-y-1">
            {p.links.map((l) => (
              <li key={l.url}><a className="text-primary hover:underline" href={l.url} target="_blank" rel="noopener noreferrer nofollow">{l.label}: {l.url.replace(/^https?:\/\//, '')}</a></li>
            ))}
            {p.portfolioFileUrl && <li><a className="text-primary hover:underline" href={p.portfolioFileUrl} target="_blank" rel="noopener noreferrer">Portfolio (file)</a></li>}
          </ul>
        </section>
      )}
    </article>
  );
}
