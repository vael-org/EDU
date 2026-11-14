import type { Metadata } from 'next';
import { Inter, Noto_Sans_Myanmar } from 'next/font/google';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';
import { I18nProvider } from '@/components/i18n-provider';
import { getLocale } from '@/lib/i18n';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans' });
// Unicode Myanmar font so Burmese renders consistently regardless of the OS
const myanmar = Noto_Sans_Myanmar({ subsets: ['myanmar'], weight: ['400', '500', '600', '700'], variable: '--font-myanmar' });

export const metadata: Metadata = {
  title: { default: 'EDU — Learn skills that move your career forward', template: '%s · EDU' },
  description: 'Expert-led online courses in English and Myanmar.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const locale = getLocale();
  return (
    <html lang={locale} className={`${inter.variable} ${myanmar.variable}`}>
      <body className="min-h-screen">
        <I18nProvider locale={locale}>{children}</I18nProvider>
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
