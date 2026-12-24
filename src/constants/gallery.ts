import type { Language } from './services';
export type GalleryItem = { id: string; category: 'Makeup' | 'Hair' | 'Nails' | 'Braids'; title: Record<Language, string>; image: string };
export const galleryItems: GalleryItem[] = [
  { id: 'g1', category: 'Makeup', title: { en: 'Luminous skin', am: 'የሚያበራ ቆዳ' }, image: 'https://images.pexels.com/photos/3762879/pexels-photo-3762879.jpeg?auto=compress&cs=tinysrgb&w=1000' },
  { id: 'g2', category: 'Hair', title: { en: 'Sculpted waves', am: 'የተቀረጸ ሞገድ' }, image: 'https://images.pexels.com/photos/3993449/pexels-photo-3993449.jpeg?auto=compress&cs=tinysrgb&w=1000' },
  { id: 'g3', category: 'Nails', title: { en: 'Quiet details', am: 'ጸጥ ያሉ ዝርዝሮች' }, image: 'https://images.pexels.com/photos/3997380/pexels-photo-3997380.jpeg?auto=compress&cs=tinysrgb&w=1000' },
  { id: 'g4', category: 'Braids', title: { en: 'Protective texture', am: 'የሚጠብቅ ጥራት' }, image: 'https://images.pexels.com/photos/3993456/pexels-photo-3993456.jpeg?auto=compress&cs=tinysrgb&w=1000' },
  { id: 'g5', category: 'Makeup', title: { en: 'The bridal glow', am: 'የሙሽራ ብርሃን' }, image: 'https://images.pexels.com/photos/1488463/pexels-photo-1488463.jpeg?auto=compress&cs=tinysrgb&w=1000' },
  { id: 'g6', category: 'Hair', title: { en: 'An effortless finish', am: 'ተፈጥሯዊ የመጨረሻ ንክኪ' }, image: 'https://images.pexels.com/photos/3993320/pexels-photo-3993320.jpeg?auto=compress&cs=tinysrgb&w=1000' },
];
