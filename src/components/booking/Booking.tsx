import { getServices } from '@/components/salon/getServices';
import { business } from '@/constants/business';
import { packages } from '@/constants/packages';
import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { BookingDesk } from './BookingDesk';

export function Booking({ lang }: { lang: Language }) {
  const services = [
    ...getServices(lang).map(({ title, slides }) => ({ title, photo: slides[0]?.src, phrase: title.toLocaleLowerCase(lang) })),
    ...packages.map(({ title, photos }) => ({ title: title[lang], photo: photos[0], phrase: lang === 'en' ? `the ${title.en}` : title[lang] })),
  ];
  return (
    <section id="book" className="book" aria-labelledby="book-title">
      <BookingDesk
        lang={lang}
        t={translations[lang].book}
        services={services}
        telegram={business.telegram}
        phone={business.phones[0]}
        // Without the bot, the visitor sends the same message from their own Telegram.
        direct={Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID)}
      />
    </section>
  );
}
