import type { Metadata } from 'next';
import { DM_Sans, Marcellus, Noto_Sans_Ethiopic, Noto_Serif_Ethiopic } from 'next/font/google';
import { notFound } from 'next/navigation';
import { InlineScript } from '@/components/InlineScript';
import { isLocale, locales } from '@/i18n';
import '../globals.css';

const dmSans = DM_Sans({ subsets: ['latin'], variable: '--font-dm-sans' });
const marcellus = Marcellus({ subsets: ['latin'], weight: '400', variable: '--font-marcellus' });
const ethiopic = Noto_Sans_Ethiopic({ subsets: ['ethiopic'], variable: '--font-ethiopic', preload: false });
const ethiopicSerif = Noto_Serif_Ethiopic({ subsets: ['ethiopic'], variable: '--font-ethiopic-serif', preload: false });

const themeScript = `try{if(localStorage.getItem('ui-theme')==='light')document.documentElement.dataset.theme='light'}catch(e){}`;

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params;
  return {
    title: 'U and I Make Up Studio | Addis Ababa',
    description: 'U and I Make Up Studio — thoughtful makeup artistry in Kolfe, Addis Ababa.',
    alternates: { canonical: `/${lang}`, languages: { en: '/en', am: '/am' } },
    // The picture comes from opengraph-image.jpg in this folder.
    openGraph: { siteName: 'U and I Make Up Studio', type: 'website', url: `/${lang}` },
    twitter: { card: 'summary_large_image' },
  };
}

export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();

  return (
    <html
      lang={lang}
      data-theme="dark"
      suppressHydrationWarning
      className={`${dmSans.variable} ${marcellus.variable} ${ethiopic.variable} ${ethiopicSerif.variable} antialiased`}
    >
      <head>
        <InlineScript html={themeScript} />
      </head>
      <body>{children}</body>
    </html>
  );
}
