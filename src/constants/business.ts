export const business = {
  name: 'U and I Make Up Studio',
  phones: [
    { display: '0912677497', international: '+251912677497' },
    { display: '+251926801627', international: '+251926801627' },
  ],
  telegram: 'https://t.me/UandImakeupstudio',
  instagram: 'https://www.instagram.com/uandimakeupandombre/',
  tiktok: 'https://www.tiktok.com/@uandimakeupandombra?_r=1&_t=ZS-9AZNHcyZupV',
  address: 'Addis Ababa, Kolfe, Atenatera, Kolfe Efoyta Yegebeya Meakel, near Tsehay Bank.',
  mapsUrl:
    'https://www.google.com/maps/search/?api=1&query=Addis%20Ababa%2C%20Kolfe%2C%20Atenatera%2C%20Kolfe%20Efoyta%20Yegebeya%20Meakel%2C%20near%20Tsehay%20Bank',
} as const;

export type Business = typeof business;
