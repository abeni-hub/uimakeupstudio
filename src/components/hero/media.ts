import type { StaticImageData } from 'next/image';
import glam from '../../../public/images/makeup/Elegant Hollywood Waves Beauty Portrait.webp';
import evening from '../../../public/images/makeup/Elegant Mauve Glamour Portrait.webp';
import tradition from '../../../public/images/hero/Elegant Side-Eye in Traditional Embroidery.webp';
import nails from '../../../public/images/nails/Glossy Burgundy and Gold Manicure.webp';
import color from '../../../public/images/hero/Glossy Chestnut Curls in the Salon.webp';
import caramel from '../../../public/images/color/Glossy Caramel Waves in a Modern Salon.webp';
import pixie from '../../../public/images/cut/Smiling Side-Swept Pixie Portrait.webp';
import braids from '../../../public/images/braid/Modern Salon Box Braids Showcase.webp';
import stylist from '../../../public/images/makeup/Salon Portrait With Hair Stylist.webp';

/** A photo, or the name of a clip in public/videos/hero (<name>.mp4, <name>-small.mp4 for phones, and <name>.webp as its first frame). */
export type Item = StaticImageData | string;

/** The three moving columns, left to right. One clip per column keeps startup light while showing motion across the wall. */
export const columns: Item[][] = [
  ['makeup', nails, caramel, tradition],
  [braids, pixie, evening, 'highlights'],
  ['ponytail', color, glam, stylist],
];
