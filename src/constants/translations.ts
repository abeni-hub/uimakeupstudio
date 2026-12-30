import type { Language } from './services';
export const translations = {
  en: {
    nav: { services: 'Services', packages: 'Packages', gallery: 'Gallery', about: 'About', contact: 'Contact', book: 'Book appointment' },
    hero: { title: 'Unveil Your Timeless Elegance', amharic: 'ውበትዎን በልዩ ጥበብ ያድምቁ', copy: 'Premier beauty, makeup artistry, and luxury styling — created around the woman you already are.', cta: 'Book appointment', explore: 'Explore services' },
    work: { title: 'See it before you book it', copy: 'Our own clients and our own work. Pick the look you like and book it.', more: 'More on TikTok', book: 'Book this look', play: 'Play', pause: 'Pause', show: 'Show', previous: 'Previous video', next: 'Next video' },
    common: { bookThis: 'Book this service', bookPackage: 'Book this package', quote: 'Contact us for pricing', close: 'Close', next: 'Next image', previous: 'Previous image' },
    compare: { title: 'Before and after', walk: 'How you walk', before: 'in', after: 'out' },
    doorway: { name: 'U is you. I is the artist behind your chair.', title: 'Come in for your hair. Leave with your nails done too.', copy: 'Hair, makeup and nails in one salon in Kolfe, Addis Ababa.' },
    services: { title: 'What can we do for you today?', copy: 'Turn the pages of our menu and book what you love.', also: 'We also do', photo: 'Photo', menu: 'Our menu', next: 'Next page' },
    book: {
      title: 'Save your chair', sentence: ['I’d like', 'service', 'on', 'day', 'at', 'hour', '. My name is', 'name', 'and my number is', 'phone'],
      blanks: { service: 'a service', day: 'a day', hour: 'a time', name: 'your name', phone: 'your phone' },
      missing: { service: 'Choose at least one service.', day: 'Choose a day.', hour: 'Choose a time that has not passed.', name: 'Tell us your name.', phone: 'Add your phone number so we can confirm.' },
      badPhone: 'Check your phone number. It should look like 0912 345 678.', next: 'Choose a day', today: 'Today', later: 'Later date', note: 'Tap any gold word to change it.',
      send: 'Send booking request', sending: 'Sending', sendTelegram: 'Send on Telegram', pressSend: 'Your message is ready in Telegram. Press send there and we will reply to confirm.',
      failed: 'That did not go through. Send it on Telegram instead; your details are kept.', thanks: 'Thank you,', confirm: 'We will confirm on', again: 'Book something else', call: 'Or call',
    },
    packages: { title: 'Signature Beauty Packages', copy: 'Everything for the occasion, planned together in one booking.' },
    gallery: { title: 'Find your look', copy: 'Our work, sorted by service. Open a photo to see it up close.', all: 'All', filter: 'Show photos of', view: 'View photo' },
    about: {
      title: 'The people behind your look', copy: 'Filmed in our own salon in Kolfe, while we work.',
      stations: {
        hair: ['Hair', 'Sew-ins, braids and curls, done by hand.'],
        nails: ['Nails', 'At the table under the lit arches, with every color on the wall.'],
        color: ['Color and styling', 'Finished by hand, curl by curl.'],
        room: ['Our salon', 'Where it all happens.'],
      },
    },
    reviews: { title: 'They said it on TikTok', copy: 'Real comments from under our videos, word for word. The translations are ours.', more: 'See our TikTok', viewer: 'A TikTok viewer' },
    faq: {
      title: 'Ask the mirror', copy: 'Pick a shade. The answer appears in the glass.',
      items: [
        { q: 'How do I book?', a: 'Fill in the gold sentence just below: choose your service, a day and a time, then send it. You can also call us.' },
        { q: 'Is my booking confirmed right away?', a: 'Not yet. We contact you to confirm it, and then the chair is yours.' },
        { q: 'How much does it cost?', a: 'It depends on the service and the look you want. Call us or write on Telegram and we will tell you the price.' },
        { q: 'Can I bring a photo of a look I love?', a: 'Yes, please do. Send it on Telegram before you come, or show us in the salon.' },
        { q: 'What is in the bridal package?', a: 'A consultation, skin preparation, bridal makeup, lashes and hairstyling, plus touch-up advice or a kit where available.' },
        { q: 'Hair, makeup and nails in one visit?', a: 'Yes. Choose more than one service when you book, and we will plan them together.' },
      ],
    },
    contact: {
      title: 'Your chair is waiting in Kolfe', address: ['Efoyta Tarmama Real Estate, 2nd floor', 'Atena Tera, Kolfe, Addis Ababa', 'Near Tsehay Bank'],
      place: 'We are here', map: 'Get directions', open: 'Open now, until 8:00 PM', closed: 'Closed now, opens at 9:00 AM', hoursLine: 'Every day, 9:00 AM to 8:00 PM',
      hoursValue: 'Monday–Sunday: 9:00 AM–8:00 PM.', call: 'Call us', write: 'Write to us', follow: 'Follow our work', data: 'Map data from OpenStreetMap',
      signs: { market: 'Atena Tera', ring: 'Ring Road' },
    },
    footer: { tagline: 'Beauty, thoughtfully made.', rights: '© U and I Make Up Studio. All Rights Reserved.' },
  },
  am: {
    nav: { services: 'አገልግሎቶች', packages: 'ፓኬጆች', gallery: 'ምስሎች', about: 'ስለ እኛ', contact: 'አድራሻ', book: 'ቀጠሮ ይያዙ' },
    hero: { title: 'ጊዜ የማይሽረውን ውበትዎን ይግለጡ', amharic: 'ውበትዎን በልዩ ጥበብ ያድምቁ', copy: 'የላቀ የውበት፣ የሜካፕ እና የስታይል ልምድ — ለእርስዎ የተዘጋጀ።', cta: 'ቀጠሮ ይያዙ', explore: 'አገልግሎቶችን ይመልከቱ' },
    work: { title: 'ከመያዝዎ በፊት ስራችንን ይመልከቱ', copy: 'የራሳችን ደንበኞች፣ የራሳችን ስራ። የወደዱትን ይምረጡ እና ይያዙ።', more: 'ተጨማሪ በቲክቶክ', book: 'ይህን ይያዙ', play: 'አጫውት', pause: 'አቁም', show: 'አሳይ', previous: 'ቀዳሚ ቪዲዮ', next: 'ቀጣይ ቪዲዮ' },
    common: { bookThis: 'ይህን ያስይዙ', bookPackage: 'ይህን ፓኬጅ ያስይዙ', quote: 'ዋጋ ለማወቅ ያነጋግሩን', close: 'ዝጋ', next: 'ቀጣይ ምስል', previous: 'ቀዳሚ ምስል' },
    compare: { title: 'በፊት እና በኋላ', walk: 'እንዲህ', before: 'ይገባሉ', after: 'ይወጣሉ' },
    doorway: { name: 'U እርስዎ ነዎት። I ደግሞ ከወንበርዎ ጀርባ ያለው ባለሙያ።', title: 'ለፀጉርዎ ይምጡ፣ ጥፍርዎንም ተሠርተው ይሂዱ።', copy: 'ፀጉር፣ ሜካፕ እና ጥፍር በአንድ ሳሎን፣ ኮልፌ፣ አዲስ አበባ።' },
    services: { title: 'ዛሬ ምን እንሥራልዎ?', copy: 'የአገልግሎት ዝርዝራችንን ገጾች ይግለጡ፣ የወደዱትን ይያዙ።', also: 'እንዲሁም እንሠራለን፦', photo: 'ምስል', menu: 'አገልግሎቶቻችን', next: 'ቀጣይ ገጽ' },
    book: {
      title: 'ወንበርዎን ይያዙ', sentence: ['day', 'hour', 'ላይ', 'service', 'እፈልጋለሁ። ስሜ', 'name', '፣ ስልኬ', 'phone', 'ነው።'],
      blanks: { service: 'አገልግሎት', day: 'ቀን', hour: 'ሰዓት', name: 'ስምዎ', phone: 'ስልክ ቁጥርዎ' },
      missing: { service: 'ቢያንስ አንድ አገልግሎት ይምረጡ።', day: 'ቀን ይምረጡ።', hour: 'ያላለፈ ሰዓት ይምረጡ።', name: 'ስምዎን ይጻፉ።', phone: 'ለማረጋገጥ ስልክ ቁጥርዎን ይጻፉ።' },
      badPhone: 'ስልክ ቁጥርዎን ያረጋግጡ። ምሳሌ፦ 0912 345 678', next: 'ቀን ይምረጡ', today: 'ዛሬ', later: 'ሌላ ቀን', note: 'ለመቀየር ወርቃማውን ቃል ይንኩ።',
      send: 'የቀጠሮ ጥያቄ ይላኩ', sending: 'በመላክ ላይ', sendTelegram: 'በቴሌግራም ይላኩ', pressSend: 'መልእክትዎ በቴሌግራም ተዘጋጅቷል። እዚያ ላክ የሚለውን ይጫኑ፣ ለማረጋገጥ እንመልሳለን።',
      failed: 'አልተላከም። እባክዎ በቴሌግራም ይላኩ፤ መረጃዎ አልጠፋም።', thanks: 'እናመሰግናለን፣', confirm: 'የምናረጋግጥልዎ በዚህ ስልክ ነው፦', again: 'ሌላ ቀጠሮ ይያዙ', call: 'ወይም ይደውሉ',
    },
    packages: { title: 'ልዩ የውበት ፓኬጆች', copy: 'ለዝግጅትዎ የሚያስፈልግዎ ሁሉ፣ በአንድ ላይ።' },
    gallery: { title: 'የሚወዱትን ያግኙ', copy: 'ስራችን በአገልግሎት ተለይቶ። በቅርበት ለማየት ፎቶ ይክፈቱ።', all: 'ሁሉም', filter: 'ፎቶዎችን በአገልግሎት ይምረጡ', view: 'ፎቶውን ይመልከቱ' },
    about: {
      title: 'ከውበትዎ ጀርባ ያሉ ሰዎች', copy: 'በኮልፌ በሚገኘው ሳሎናችን፣ በስራ ላይ ሳለን የተቀረጸ።',
      stations: {
        hair: ['ፀጉር', 'ሽሩባ፣ ከርል እና ሶው-ኢን፣ በእጅ የሚሰራ።'],
        nails: ['ጥፍር', 'በሚያበሩት መደርደሪያዎች ስር፣ ሁሉም ቀለሞች በግድግዳው ላይ።'],
        color: ['ቀለም እና ስታይል', 'በእጅ፣ ከርል በከርል የሚጠናቀቅ።'],
        room: ['ሳሎናችን', 'ሁሉም ነገር የሚሰራበት ቦታ።'],
      },
    },
    reviews: { title: 'በቲክቶክ እንዲህ ብለውናል', copy: 'ከቪዲዮዎቻችን ስር የተጻፉ እውነተኛ አስተያየቶች፣ ቃል በቃል። ትርጉሙ የእኛ ነው።', more: 'ቲክቶካችንን ይመልከቱ', viewer: 'የቲክቶክ ተመልካች' },
    faq: {
      title: 'መስታወቱን ይጠይቁ', copy: 'አንዱን ቀለም ይምረጡ። መልሱ በመስታወቱ ላይ ይታያል።',
      items: [
        { q: 'እንዴት ቀጠሮ እይዛለሁ?', a: 'ከታች ያለውን ወርቃማ ዓረፍተ ነገር ይሙሉ፦ አገልግሎት፣ ቀን እና ሰዓት ይምረጡና ይላኩ። መደወልም ይችላሉ።' },
        { q: 'ቀጠሮዬ ወዲያው ይረጋገጣል?', a: 'ገና ነው። ለማረጋገጥ እናገኝዎታለን፤ ከዚያ ወንበሩ የእርስዎ ነው።' },
        { q: 'ዋጋው ስንት ነው?', a: 'እንደ አገልግሎቱ እና እንደሚፈልጉት ስታይል ይለያያል። ይደውሉልን ወይም በቴሌግራም ይጻፉልን፣ ዋጋውን እንነግርዎታለን።' },
        { q: 'የወደድኩትን ስታይል ፎቶ ማምጣት እችላለሁ?', a: 'አዎ። ከመምጣትዎ በፊት በቴሌግራም ይላኩልን፣ ወይም ሳሎን ሲመጡ ያሳዩን።' },
        { q: 'የሙሽራ ፓኬጅ ምን ያካትታል?', a: 'ምክክር፣ የቆዳ ዝግጅት፣ የሙሽራ ሜካፕ፣ ላሽ እና የፀጉር ስታይል፣ እንዲሁም የመንካት መመሪያ ወይም ኪት ካለ።' },
        { q: 'ፀጉር፣ ሜካፕ እና ጥፍር በአንድ ጊዜ ይቻላል?', a: 'አዎ። ቀጠሮ ሲይዙ ከአንድ በላይ አገልግሎት ይምረጡ፣ አብረን እናቅዳቸዋለን።' },
      ],
    },
    contact: {
      title: 'ወንበርዎ ኮልፌ ላይ ይጠብቅዎታል', address: ['እፎይታ ተርማማ ሪልስቴት፣ 2ኛ ፎቅ', 'አጠና ተራ፣ ኮልፌ፣ አዲስ አበባ', 'ከፀሐይ ባንክ አጠገብ'],
      place: 'እዚህ ነን', map: 'አቅጣጫ ያግኙ', open: 'አሁን ክፍት ነን፣ እስከ ምሽቱ 2:00', closed: 'አሁን ዝግ ነን፣ ከጠዋቱ 3:00 ይከፈታል', hoursLine: 'በየቀኑ፣ ከጠዋቱ 3:00 እስከ ምሽቱ 2:00',
      hoursValue: 'ከሰኞ እስከ እሑድ፡ ከጠዋቱ 3:00 እስከ ማታ 2:00 ሰዓት።', call: 'ይደውሉልን', write: 'ይጻፉልን', follow: 'ስራችንን ይከተሉ', data: 'የካርታ መረጃ ከOpenStreetMap',
      signs: { market: 'አጠና ተራ', ring: 'ቀለበት መንገድ' },
    },
    footer: { tagline: 'ውበት፣ በጥንቃቄ የተሰራ።', rights: '© U and I Make Up Studio. All Rights Reserved.' },
  },
} as const;
export type Translations = typeof translations.en | typeof translations.am;
export type { Language };
