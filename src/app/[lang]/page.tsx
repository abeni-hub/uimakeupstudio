import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { Booking } from '@/components/booking/Booking';
import { BeforeAfter } from '@/components/compare/BeforeAfter';
import { Contact } from '@/components/contact/Contact';
import { Footer } from '@/components/contact/Footer';
import { Faq } from '@/components/faq/Faq';
import { Gallery } from '@/components/gallery/Gallery';
import { Hero } from '@/components/hero/Hero';
import { Packages } from '@/components/packages/Packages';
import { Reviews } from '@/components/reviews/Reviews';
import { Salon } from '@/components/salon/Salon';
import { Studio } from '@/components/studio/Studio';
import { RealWork } from '@/components/work/RealWork';
import { isLocale } from '@/i18n';

export default async function Page({ params }: PageProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();

  return (
    <>
      <main>
        <Suspense fallback={<Hero lang={lang} live={false} />}>
          <Hero lang={lang} />
        </Suspense>
        <Suspense fallback={<RealWork lang={lang} live={false} />}>
          <RealWork lang={lang} />
        </Suspense>
        <Suspense fallback={<BeforeAfter lang={lang} live={false} />}>
          <BeforeAfter lang={lang} />
        </Suspense>
        <Suspense fallback={<div className="min-h-[40svh] bg-[#070402]" />}>
          <Salon lang={lang} />
        </Suspense>
        <Suspense fallback={<div className="min-h-[40svh] bg-[#070402]" />}>
          <Packages lang={lang} />
        </Suspense>
        <Suspense fallback={<Gallery lang={lang} live={false} />}>
          <Gallery lang={lang} />
        </Suspense>
        <Suspense fallback={<Studio lang={lang} live={false} />}>
          <Studio lang={lang} />
        </Suspense>
        <Reviews lang={lang} />
        <Faq lang={lang} />
        <Suspense fallback={<div className="min-h-[40svh] bg-[#070402]" />}>
          <Booking lang={lang} />
        </Suspense>
        <Suspense fallback={<Contact lang={lang} live={false} />}>
          <Contact lang={lang} />
        </Suspense>
      </main>
      <Footer lang={lang} />
    </>
  );
}
