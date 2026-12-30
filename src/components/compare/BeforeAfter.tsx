import { services, type Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { comparisons } from './comparisons';
import { Compare } from './Compare';

export function BeforeAfter({ lang }: { lang: Language }) {
  const looks = comparisons.map(({ label, services: ids, ...look }) => ({
    ...look,
    label: label[lang],
    services: services.filter(({ id }) => ids.includes(id)).map(({ title }) => title[lang]),
  }));
  return <Compare looks={looks} t={translations[lang].compare} book={translations[lang].work.book} />;
}
