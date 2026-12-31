import type { StaticImageData } from 'next/image';
import type { Language } from '@/constants/services';
import after0 from '../../../public/images/beforeafter/after.webp';
import after1 from '../../../public/images/beforeafter/after1.webp';
import after2 from '../../../public/images/beforeafter/after2.webp';
import after3 from '../../../public/images/beforeafter/after3.webp';
import before0 from '../../../public/images/beforeafter/before.webp';
import before1 from '../../../public/images/beforeafter/before1.webp';
import before2 from '../../../public/images/beforeafter/before2.webp';
import before3 from '../../../public/images/beforeafter/before3.webp';

/** Where the point between the eyes sits in the photo (0 to 1), and how much to enlarge the photo. */
type Shot = { image: StaticImageData | string; eyes: [x: number, y: number]; zoom: number };
export type Comparison = {
  id: string;
  label: Record<Language, string>;
  /** Ids from constants/services, filled in when the visitor books this look. */
  services: string[];
  /** Height in the frame at which both pairs of eyes are placed, so the face stays put as the line passes. */
  eyeLine: number;
  before: Shot;
  after: Shot;
};

export const comparisons: Comparison[] = [
  {
    id: 'color-treatment',
    label: { en: 'Color and treatment', am: 'የፀጉር ቀለም እና ትሪትመንት' },
    services: ['color', 'treatment'],
    eyeLine: 0.37,
    before: { image: before0, eyes: [0.483, 0.45], zoom: 1.65 },
    after: { image: after0, eyes: [0.558, 0.33], zoom: 1.14 },
  },
  {
    id: 'brows-makeup',
    label: { en: 'Brows and makeup', am: 'ቅንድብ እና ሜካፕ' },
    services: ['eyebrows', 'makeup'],
    eyeLine: 0.4,
    before: { image: before2, eyes: [0.5, 0.466], zoom: 1.3 },
    after: { image: after2, eyes: [0.454, 0.38], zoom: 1.11 },
  },
  {
    id: 'cut-color',
    label: { en: 'Haircut and color', am: 'የፀጉር ቁረጥ እና ቀለም' },
    services: ['haircut', 'color'],
    eyeLine: 0.53,
    before: { image: before3, eyes: [0.394, 0.634], zoom: 1.3 },
    after: { image: after3, eyes: [0.52, 0.47], zoom: 1.15 },
  },
  {
    id: 'makeup',
    label: { en: 'Full makeup', am: 'ሙሉ ሜካፕ' },
    services: ['makeup'],
    eyeLine: 0.45,
    before: { image: before1, eyes: [0.59, 0.473], zoom: 1.23 },
    after: { image: after1, eyes: [0.5375, 0.469], zoom: 1.1 },
  },
];
