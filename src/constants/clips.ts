import type { Language } from './services';

/**
 * Clips are matched to a service by how their file name starts: public/videos/work/color2.mp4 is a "color" clip.
 * An image with the same name (color2.jpg) is used as its cover.
 */
export const clipServices = [
  { files: ['braid'], label: { en: 'Braids', am: 'ሽሩባ' } },
  { files: ['color'], label: { en: 'Hair color', am: 'የፀጉር ቀለም' } },
  { files: ['cut'], label: { en: 'Haircut', am: 'የፀጉር ቁረጥ' } },
  /** A look around the salon rather than a service. */
  { files: ['service', 'salon'], tour: true, label: { en: 'Inside our salon', am: 'በሳሎናችን ውስጥ' } },
  { files: ['sawin', 'sewin'], label: { en: 'Sew-in', am: 'ሶው-ኢን' } },
  /** The strongest before/after, so the row opens on it. */
  { files: ['makeup'], lead: true, label: { en: 'Makeup', am: 'ሜካፕ' } },
  { files: ['pony'], label: { en: 'Ponytail', am: 'ፖኒቴል' } },
  { files: ['eyebrow', 'brow'], label: { en: 'Eyebrows', am: 'ቅንድብ' } },
  { files: ['treatment'], label: { en: 'Hair treatment', am: 'የፀጉር ትሪትመንት' } },
  { files: ['nail'], label: { en: 'Nails', am: 'ጥፍር' } },
  { files: ['manipedi', 'pedicure', 'manicure'], label: { en: 'Manicure & pedicure', am: 'ሜኒኪዩር እና ፔዲኪዩር' } },
] as const satisfies readonly { files: readonly string[]; lead?: true; tour?: true; label: Record<Language, string> }[];

export type Clip = {
  id: string;
  label: string;
  service?: string;
  lead?: boolean;
  tour?: boolean;
  /** Missing only for the development placeholders. */
  src?: string;
  poster?: string;
};
