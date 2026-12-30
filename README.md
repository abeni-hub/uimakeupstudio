# U and I Make Up Studio

The studio's website, in English (`/en`) and Amharic (`/am`). Built with Next.js.

## Run it

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

Before publishing, run `pnpm typecheck`, `pnpm lint` and `pnpm build`.

## Add or change things

| What | Where |
| --- | --- |
| A photo of a service (menu, gallery and booking) | Put it in that service's folder in `public/images`: `makeup`, `braid`, `color`, `sewin`, `nails`, `cut`, `treatment`, `pedi`. For eyebrows, make a folder called `eyebrow`. |
| A video in "See it before you book it" | `public/videos/work`. Start the name with the service, such as `color4.mp4`, and add a cover with the same name (`color4.webp`). |
| A video in the menu | `public/videos/services`, with a `.webp` cover, then list it in `src/constants/services.ts`. |
| Before and after photos | `public/images/beforeafter`, placed in `src/components/compare/comparisons.ts`. |
| Photos and videos at the top of the page | `src/components/hero/media.ts` |
| All text, in both languages | `src/constants/translations.ts` |
| Services, packages, reviews | `services.ts`, `packages.ts` and `reviews.ts` in `src/constants` |
| Phone numbers, links, opening hours | `src/constants/business.ts` |

After adding files, restart `pnpm dev`, or build again if the site is already online.

## Folders

- `src/app`: the page, its styles (`globals.css`), icons and share picture
- `src/components`: one folder for each section of the page
- `src/constants`: text and business details
- `public`: the photos, videos and map data the site shows
- `media`: original files that the site does not use. Git ignores this folder, so keep your own backup of it.
