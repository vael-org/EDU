import { Award, BadgeCheck, PlayCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { PrefsSwitcher } from '@/components/site/prefs-switcher';
import { getCurrency } from '@/lib/currency';
import { getT } from '@/lib/i18n';

export default function AuthLayout({ children }: { children: ReactNode }) {
  const t = getT();
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-700 via-violet-700 to-fuchsia-700 p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-black/10" />
        <Logo className="relative text-white [&>span:first-child]:bg-white [&>span:first-child]:text-indigo-700" />
        <div className="relative mt-auto max-w-md space-y-6">
          <h2 className="text-4xl font-bold leading-tight">{t('home.heroTitle')}</h2>
          {[[PlayCircle, t('home.v1t')], [BadgeCheck, t('home.v2t')], [Award, t('home.v3t')]].map(([I, label]) => {
            const Icon = I as typeof PlayCircle;
            return <p key={String(label)} className="flex items-center gap-3 text-white/90"><Icon className="h-5 w-5" /> {String(label)}</p>;
          })}
        </div>
      </div>
      <div className="flex flex-col">
        <div className="flex items-center justify-between p-6">
          <Logo className="lg:invisible" />
          <PrefsSwitcher currency={getCurrency()} />
        </div>
        <div className="flex flex-1 items-center justify-center px-6 pb-16">
          <div className="w-full max-w-sm">{children}</div>
        </div>
      </div>
    </div>
  );
}
