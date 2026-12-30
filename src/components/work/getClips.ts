import 'server-only';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { clipServices, type Clip } from '@/constants/clips';
import type { Language } from '@/constants/services';

const VIDEO = /\.(mp4|webm)$/i;
const IMAGE = /\.(jpe?g|png|webp|avif)$/i;

/** Reads the studio's clips from public/videos/work, one of each service first so the row stays varied. */
export function getClips(lang: Language): Clip[] {
  let files: string[] = [];
  try {
    files = readdirSync(path.join(process.cwd(), 'public', 'videos', 'work')).sort();
  } catch {
    // No folder yet: treated as no clips.
  }

  const groups = clipServices.map(({ files: names, label, ...flags }) =>
    files
      .filter((file) => VIDEO.test(file) && names.some((name) => file.toLowerCase().startsWith(name)))
      .map((file): Clip => {
        const id = file.replace(VIDEO, '');
        const poster = files.find((other) => IMAGE.test(other) && other.replace(IMAGE, '') === id);
        return {
          id,
          label: label[lang],
          ...flags,
          src: `/videos/work/${encodeURIComponent(file)}`,
          poster: poster && `/videos/work/${encodeURIComponent(poster)}`,
        };
      }),
  );
  const rounds = Math.max(0, ...groups.map((group) => group.length));
  const clips = Array.from({ length: rounds }, (_, i) => groups.flatMap((group) => group.slice(i, i + 1))).flat();

  if (clips.length === 0 && process.env.NODE_ENV === 'development') {
    return clipServices.slice(0, 5).map(({ files: [id], label }) => ({ id, label: label[lang] }));
  }
  return clips;
}
