export const business = {
  name: 'U and I Make Up Studio',
  phones: [
    { display: '0912677497', international: '+251912677497' },
    { display: '+251926801627', international: '+251926801627' },
  ],
  telegram: 'https://t.me/UandImakeupstudio',
  instagram: 'https://www.instagram.com/uandimakeupandombre/',
  tiktok: 'https://www.tiktok.com/@uandimakeupandombra?_r=1&_t=ZS-9AZNHcyZupV',
  /** Between Efoyta and the Tsehay Bank branch beside it on the map; good to about 100 metres until the owner sends an exact pin. */
  mapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=9.0419%2C38.7132',
} as const;

/** Whole hours, in the studio's own time. `lastStart` is the last appointment of the day; the studio closes at `close`. */
export const hours = { open: 9, lastStart: 19, close: 20 } as const;

export type Business = typeof business;
