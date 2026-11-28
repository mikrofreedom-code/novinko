// Zoznamy zdrojov – jedno miesto pravdy.

// Obnoviť až po overení podmienok jednotlivých zdrojov pre verejný agregátor.
const PUBLIC_RSS_ENABLED = false;
const PUBLIC_FEEDS = [
  // 🇸🇰 SLOVENSKO
  { url: "https://www.sme.sk/rss", category: "slovensko", source: "SME" },
  { url: "https://www.aktuality.sk/rss/", category: "slovensko", source: "Aktuality" },
  { url: "https://www.hlavnespravy.sk/feed/", category: "slovensko", source: "Hlavné správy" },
  { url: "https://dennikn.sk/feed/", category: "slovensko", source: "Denník N" },
  { url: "https://refresher.sk/rss", category: "slovensko", source: "Refresher" },
  { url: "https://www.startitup.sk/feed/", category: "slovensko", source: "Startitup" },
  { url: "https://www.pluska.sk/rss.xml", category: "slovensko", source: "Pluska" },

  // 💰 EKONOMIKA
  { url: "https://hnonline.sk/rss", category: "ekonomika", source: "HNonline" },
  { url: "https://trend.sk/rss.xml", category: "ekonomika", source: "Trend" },

  // ⚽ ŠPORT
  { url: "https://sport.pravda.sk/rss/xml", category: "sport", source: "Pravda / Šport" },

  // ₿ KRYPTO
  // lang: "en" → gatherRss() v build.js tieto BLOKUJE (surové anglické titulky
  // sa nezobrazujú na webe). Zrušiť blokovanie = vymazať `lang: "en"` z týchto riadkov.
  { url: "https://cointelegraph.com/rss", category: "krypto", source: "CoinTelegraph", lang: "en" },
  { url: "https://www.coindesk.com/arc/outboundfeeds/rss/", category: "krypto", source: "CoinDesk", lang: "en" },
  { url: "https://cryptonews.com/news/feed/", category: "krypto", source: "CryptoNews", lang: "en" },
  { url: "https://decrypt.co/feed", category: "krypto", source: "Decrypt", lang: "en" },
  { url: "https://beincrypto.com/feed/", category: "krypto", source: "BeInCrypto", lang: "en" },
  { url: "https://ambcrypto.com/feed/", category: "krypto", source: "AMBCrypto", lang: "en" },
  { url: "https://bitcoinmagazine.com/.rss/full/", category: "krypto", source: "Bitcoin Magazine", lang: "en" },
  { url: "https://www.theblock.co/rss.xml", category: "krypto", source: "The Block", lang: "en" },
];

const FEEDS = PUBLIC_RSS_ENABLED ? PUBLIC_FEEDS : [];

module.exports = { FEEDS };
