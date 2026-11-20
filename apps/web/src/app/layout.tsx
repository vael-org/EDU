import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';
import { I18nProvider } from '@/components/i18n-provider';
import { getLocale } from '@/lib/i18n';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  title: { default: 'EDU — Vaardigheden die je loopbaan vooruithelpen', template: '%s · EDU' },
  description: 'Online cursussen van experts, in het Nederlands en Engels.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const locale = getLocale();
  return (
    <html lang={locale} className={inter.variable}>
      <body className="min-h-screen">
        <I18nProvider locale={locale}>{children}</I18nProvider>
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
