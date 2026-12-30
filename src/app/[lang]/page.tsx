import { notFound } from 'next/navigation';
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
        <Hero lang={lang} />
        <RealWork lang={lang} />
        <BeforeAfter lang={lang} />
        <Salon lang={lang} />
        <Packages lang={lang} />
        <Gallery lang={lang} />
        <Studio lang={lang} />
        <Reviews lang={lang} />
        <Faq lang={lang} />
        <Booking lang={lang} />
        <Contact lang={lang} />
      </main>
      <Footer lang={lang} />
    </>
  );
}
