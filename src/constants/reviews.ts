type Review = {
  /** The name shown on TikTok; left out when the account shows none. */
  name?: string;
  /** Exactly as written, spelling included. Never correct or invent one. */
  text: string;
  lang: 'am' | 'am-Latn' | 'en';
  /** Our own translations, for readers of the other language or script. */
  en?: string;
  am?: string;
};

/** Real comments from under the studio's TikTok videos, copied from the owner's screenshots. */
export const reviews: Review[] = [
  { name: 'tikikil zetseat', text: 'የእውነት ምርጥ ስራ እጃቹ ይባረክ🙏🙏🙏', lang: 'am', en: 'Truly great work. Bless your hands.' },
  { name: 'kidi(kidst)', text: 'betam des yemil new ❤️❤️❤️ fegegtachew yibekal ❤️❤️❤️❤️❤️', lang: 'am-Latn', en: 'So lovely. Their smiles say enough.', am: 'በጣም ደስ የሚል ነው፣ ፈገግታቸው ይበቃል' },
  { name: 'hana mariam21✝️', text: 'my favorite 😍', lang: 'en', am: 'የእኔ ምርጫ' },
  { name: 'Elsa', text: 'በጣም ጎበዝ ነህ በእውነት 🥰🥰🥰', lang: 'am', en: 'You are really talented, truly.' },
  { name: 'k_MAX Beting', text: 'ያምራል እንመጣለን', lang: 'am', en: 'It’s beautiful. We’re coming.' },
  { name: 'queen. gech', text: 'ምርጥ ቤት🥰🥰🥰', lang: 'am', en: 'The best place.' },
  { name: 'Abdi jibat', text: 'bro good jop', lang: 'en', am: 'ወንድሜ፣ ጥሩ ሥራ' },
  { name: 'kidi(kidst)', text: 'wawww', lang: 'en' },
  { name: 'queen. gech', text: 'mrt sra👏👏👏👏', lang: 'am-Latn', en: 'Great work.', am: 'ምርጥ ሥራ' },
  { text: 'Wow', lang: 'en' },
];
