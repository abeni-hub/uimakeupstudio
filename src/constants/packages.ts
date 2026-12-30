import type { Language } from './services';
/** With several photos, each one belongs to the item at the same place in `items`. */
export type BeautyPackage = {
  id: string;
  title: Record<Language, string>;
  description: Record<Language, string>;
  bestFor: Record<Language, string>;
  items: Record<Language, string[]>;
  photos: string[];
};
export const packages: BeautyPackage[] = [
  {
    id: 'bridal',
    title: { en: 'Bridal Radiance Package', am: 'ልዩ የሙሽራ ብርሃን ፓኬጅ' },
    description: {
      en: 'A calm, complete beauty ritual for your most meaningful day.',
      am: 'ለአስፈላጊው ቀንዎ የተሟላ እና ጸጥ ያለ የውበት ልምድ።',
    },
    bestFor: { en: 'Best for brides and wedding celebrations.', am: 'ለሙሽራዎች እና ለሰርግ ዝግጅቶች።' },
    items: {
      en: [
        'Personalized bridal consultation',
        'Skin preparation',
        'Bridal makeup',
        'Lash application',
        'Bridal hairstyling',
        'Touch-up guidance or kit, where available',
      ],
      am: ['የግል የሙሽራ ምክክር', 'የቆዳ ዝግጅት', 'የሙሽራ ሜካፕ', 'የላሽ አተገባበር', 'የሙሽራ የፀጉር ስታይል', 'የመንካት መመሪያ ወይም ኪት ካለ'],
    },
    photos: ['/images/hero/Elegant Side-Eye in Traditional Embroidery.webp'],
  },
  {
    id: 'evening',
    title: { en: 'Evening Glam Package', am: 'የምሽት ግላም ፓኬጅ' },
    description: { en: 'Polished beauty for the celebration that deserves a little extra.', am: 'ለልዩ ዝግጅትዎ የተጠራ ውበት።' },
    bestFor: { en: 'Best for parties, celebrations, and special occasions.', am: 'ለድግሶች፣ በዓላት እና ልዩ አጋጣሚዎች።' },
    items: {
      en: ['Complexion preparation', 'Evening or event makeup', 'Eye makeup and lashes', 'Hairstyling', 'Finishing touches'],
      am: ['የፊት ቆዳ ዝግጅት', 'የምሽት ወይም የዝግጅት ሜካፕ', 'የዓይን ሜካፕ እና ላሽ', 'የፀጉር ስታይል', 'የመጨረሻ ንክኪዎች'],
    },
    photos: ['/images/makeup/Elegant Mauve Glamour Portrait.webp'],
  },
  {
    id: 'vip',
    title: { en: 'VIP Full Salon Experience', am: 'ልዩ ሙሉ ሳሎን ልምድ' },
    description: {
      en: 'A coordinated head-to-toe experience, thoughtfully paced for you.',
      am: 'ለእርስዎ የተዘጋጀ የሙሉ ሰውነት የውበት ልምድ።',
    },
    bestFor: { en: 'Best for customers seeking a coordinated beauty experience.', am: 'የተቀናጀ የውበት ልምድ ለሚፈልጉ።' },
    items: {
      en: ['Makeup artistry', 'Hairstyling', 'Manicure', 'Pedicure', 'Personalized beauty preparation'],
      am: ['የሜካፕ ጥበብ', 'የፀጉር ስታይል', 'ሜኒኪዩር', 'ፔዲኪዩር', 'የግል የውበት ዝግጅት'],
    },
    photos: [
      '/images/makeup/Elegant Hollywood Waves Beauty Portrait.webp',
      '/images/color/Glossy Caramel Waves in a Modern Salon.webp',
      '/images/nails/Split-Panel Gold French Tip Manicure (Edited).webp',
      '/images/pedi/Upscale Salon Pedicure Session.webp',
      '/images/makeup/Salon Portrait With Hair Stylist.webp',
    ],
  },
];
