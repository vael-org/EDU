import { Briefcase, Brain, Code2, GraduationCap, Languages, Palette, Sprout, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const ICONS: Record<string, LucideIcon> = { code: Code2, brain: Brain, palette: Palette, briefcase: Briefcase, languages: Languages, sprout: Sprout };
const GRADIENTS = [
  'from-indigo-500 via-violet-500 to-fuchsia-500',
  'from-sky-500 via-blue-600 to-indigo-700',
  'from-emerald-500 via-teal-500 to-cyan-600',
  'from-amber-400 via-orange-500 to-rose-500',
  'from-rose-500 via-pink-500 to-purple-600',
  'from-slate-700 via-slate-800 to-indigo-900',
  'from-cyan-500 via-sky-600 to-blue-700',
  'from-lime-500 via-emerald-600 to-teal-700',
];

/** Course thumbnail, or a generated cover (stable per course) when none is uploaded. */
export function CourseCover({ title, slug, icon, src, className, size = 'md' }: { title: string; slug: string; icon?: string | null; src?: string | null; className?: string; size?: 'sm' | 'md' | 'lg' }) {
  if (src) {
    return <img src={src} alt="" className={cn('aspect-video w-full object-cover', className)} />;
  }
  const hash = [...slug].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const Icon = (icon && ICONS[icon]) || GraduationCap;
  return (
    <div className={cn('relative aspect-video w-full overflow-hidden bg-gradient-to-br', GRADIENTS[hash % GRADIENTS.length], className)} aria-hidden>
      <svg className="absolute inset-0 h-full w-full opacity-[0.12]" aria-hidden>
        <defs>
          <pattern id={`p-${hash}`} width="24" height="24" patternUnits="userSpaceOnUse" patternTransform={`rotate(${hash % 90})`}>
            <circle cx="2" cy="2" r="1.6" fill="white" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#p-${hash})`} />
      </svg>
      <div className="absolute -bottom-6 -right-6 h-32 w-32 rounded-full bg-white/10" />
      <div className="absolute -left-10 -top-10 h-40 w-40 rounded-full bg-black/10" />
      <Icon className={cn('absolute text-white/90 drop-shadow', size === 'lg' ? 'left-8 top-8 h-16 w-16' : size === 'sm' ? 'left-3 top-3 h-6 w-6' : 'left-5 top-5 h-10 w-10')} strokeWidth={1.6} />
      {size !== 'sm' && (
        <p className={cn('absolute bottom-0 left-0 right-0 line-clamp-2 p-5 font-semibold leading-snug text-white drop-shadow', size === 'lg' ? 'text-2xl' : 'text-base')}>{title}</p>
      )}
    </div>
  );
}
