import 'server-only';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { services, type Language } from '@/constants/services';

export type Slide = { src: string; video?: string };
export type ServicePage = { id: string; title: string; detail: string; slides: Slide[] };

const IMAGE = /\.(jpe?g|png|webp|avif)$/i;
const MAX_SLIDES = 5;
const publicDir = path.join(process.cwd(), 'public');
const toUrl = (...parts: string[]) => `/${parts.map(encodeURIComponent).join('/')}`;

/** Reads each service's photos from its folder, so adding a photo to the folder is all it takes to show it. */
function readPhotos(): Map<string, string[]> {
  let folders: string[] = [];
  try {
    folders = readdirSync(path.join(publicDir, 'images'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch {
    // No images folder: videos only.
  }

  return new Map(services.map(({ id, folders: names }) => [
    id,
    folders
      .filter((folder) => names.some((name) => folder.toLowerCase().startsWith(name)))
      .flatMap((folder) =>
        readdirSync(path.join(publicDir, 'images', folder))
          .filter((file) => IMAGE.test(file))
          .sort()
          .map((file) => toUrl('images', folder, file)),
      ),
  ]));
}

/** Every service that has photos, with all of them. */
export function getPhotos(lang: Language) {
  const photos = readPhotos();
  return services
    .map(({ id, title }) => ({ id, title: title[lang], photos: photos.get(id) ?? [] }))
    .filter((service) => service.photos.length > 0);
}

export function getServices(lang: Language): ServicePage[] {
  const all = readPhotos();
  return services.map(({ id, videos = [], title, detail }) => {
    const photos = (all.get(id) ?? []).map((src): Slide => ({ src }));
    const clips = videos
      .filter((name) => ['mp4', 'webp'].every((ext) => existsSync(path.join(publicDir, 'videos', `${name}.${ext}`))))
      .map((name): Slide => ({ src: `/videos/${name}.webp`, video: `/videos/${name}.mp4` }));

    // A photo first, because it is the sharpest cover; then the moving proof.
    const slides = [...photos.slice(0, 1), ...clips, ...photos.slice(1)].slice(0, MAX_SLIDES);
    return { id, title: title[lang], detail: detail[lang], slides };
  });
}
