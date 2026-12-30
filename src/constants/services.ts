export type Language = 'en' | 'am';

/**
 * The studio menu, in the order of its pages.
 * Photos: every image in the public/images folder whose name starts with one of `folders`.
 * Videos: names of files in public/videos, without the extension.
 * A service with neither is listed as text until its first photo is added.
 */
export type Service = {
  id: string;
  folders: string[];
  videos?: string[];
  title: Record<Language, string>;
  detail: Record<Language, string>;
};

export const services: Service[] = [
  {
    id: 'makeup',
    folders: ['makeup'],
    videos: ['services/makeup2'],
    title: { en: 'Makeup', am: 'ሜካፕ' },
    detail: { en: 'Bridal, evening and soft natural looks.', am: 'ለሙሽራ፣ ለምሽት እና ለስላሳ ተፈጥሯዊ ሜካፕ።' },
  },
  {
    id: 'braids',
    folders: ['braid'],
    title: { en: 'Braids', am: 'ሽሩባ' },
    detail: { en: 'Knotless and box braids, cornrows and twists.', am: 'ኖትለስ እና ቦክስ ብሬድ፣ ሽሩባ እና ትዊስት።' },
  },
  {
    id: 'color',
    folders: ['color', 'colour'],
    videos: ['services/color1'],
    title: { en: 'Hair color', am: 'የፀጉር ቀለም' },
    detail: { en: 'Highlights, streaks and ombré.', am: 'ሃይላይት፣ ስትሪክስ እና ኦምብሬ።' },
  },
  {
    id: 'sew-in',
    folders: ['sewin', 'sew-in', 'sawin'],
    videos: ['services/sawin2'],
    title: { en: 'Sew-in', am: 'ሶው-ኢን' },
    detail: { en: 'Curly, wavy or straight, sewn in by hand.', am: 'ከርሊ፣ ዌቭ ወይም ቀጥ ያለ፣ በእጅ የሚሰፋ።' },
  },
  {
    id: 'nails',
    folders: ['nail'],
    title: { en: 'Nails', am: 'ጥፍር' },
    detail: { en: 'Full sets, acrylic, gel and nail art.', am: 'ሙሉ ኤክስቴንሽን፣ አክሪሊክ፣ ጄል እና የጥፍር ጥበብ።' },
  },
  {
    id: 'haircut',
    folders: ['cut', 'haircut'],
    videos: ['services/cut'],
    title: { en: 'Haircut', am: 'የፀጉር ቁረጥ' },
    detail: { en: 'Pixies, bobs and layers, cut and styled.', am: 'ፒክሲ፣ ቦብ እና ሌየር፣ ተቆርጦ ስታይል የሚደረግ።' },
  },
  {
    id: 'treatment',
    folders: ['treatment', 'hair treatment'],
    videos: ['services/treatment'],
    title: { en: 'Hair treatment', am: 'የፀጉር ትሪትመንት' },
    detail: { en: 'Steam and care worked in by hand.', am: 'በእንፋሎት እና በእጅ የሚሰጥ የፀጉር እንክብካቤ።' },
  },
  {
    id: 'mani-pedi',
    folders: ['mani', 'pedi'],
    videos: ['services/pedicure'],
    title: { en: 'Manicure & pedicure', am: 'ሜኒኪዩር እና ፔዲኪዩር' },
    detail: { en: 'Hands and feet, cleaned, shaped and polished.', am: 'የእጅ እና የእግር ጥፍር ጽዳት፣ ቅርጽ እና ቀለም።' },
  },
  {
    id: 'eyebrows',
    folders: ['eyebrow', 'brow'],
    title: { en: 'Eyebrows', am: 'ቅንድብ' },
    detail: { en: 'Threading and shaping.', am: 'በክር ማስተካከል እና ቅርጽ ማውጣት።' },
  },
];
