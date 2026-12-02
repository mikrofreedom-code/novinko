// Poskladá pripravené spravodajstvo. Jedna logika pre cron (refresh-feeds)
// aj pre núdzové živé načítanie (fetch-rss fallback).
const { fetchUrl } = require("./net");
const { parseRSS } = require("./rss");
const { parseTasr, TASR_URL, TASR_SOURCE } = require("./tasr");
const { FEEDS } = require("./feeds");
const { fetchSheetItems } = require("./sheets");
const { CATS, MAX_ITEMS, MAX_AGE_HOURS, MIN_SECTION_ITEMS } = require("./config");

const CAT_ORDER = ["slovensko", "svet", "ekonomika", "sport", "krypto", "ai"];

async function gatherRss(categoryFilter = "all") {
  // Blokuj surové anglické RSS (lang: "en" vo feeds.js) — zobrazovali by sa
  // nepreložené priamo na webe. Zrušiť blokovanie = vymazať tento .filter riadok.
  const bySection = categoryFilter === "all" ? FEEDS : FEEDS.filter((f) => f.category === categoryFilter);
  const feeds = bySection.filter((f) => f.lang !== "en");
  if (categoryFilter === "all" || RSS_KATEGORIE.has(categoryFilter) || categoryFilter === "ekonomika") {
    feeds.push({ url: TASR_URL, source: TASR_SOURCE });
  }
  const results = await Promise.allSettled(
    feeds.map(async (feed) => {
      const xml = await fetchUrl(feed.url, { timeout: 6000 });
      if (feed.url === TASR_URL) {
        return parseTasr(xml).filter((item) => categoryFilter === "all" || item.category === categoryFilter);
      }
      const parsed = parseRSS(xml, { source: feed.source, category: feed.category, limit: 20 });
      return parsed.map((it) => ({ ...it, image: "" })); // RSS obrázky nezobrazujeme (autorské práva)
    })
  );

  const bySource = {};
  results
    .filter((r) => r.status === "fulfilled")
    .flatMap((r) => r.value)
    .forEach((item) => {
      (bySource[item.source] = bySource[item.source] || []).push(item);
    });
  Object.values(bySource).forEach((arr) =>
    arr.sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate))
  );

  const sources = Object.values(bySource);
  const out = [];
  let i = 0;
  while (out.length < MAX_ITEMS * 2 && sources.some((s) => s.length > 0)) {
    const src = sources[i % sources.length];
    if (src.length > 0) out.push(src.shift());
    i++;
  }
  return out;
}

// Ťaháme VŠETKY vlastné články (aj staršie než MAX_AGE_HOURS) a vek riešime až
// pri skladaní kategórie — inak by sa staré zahodili tu a freshFirst by nemal
// čím doplniť prázdnu sekciu.
// Chyba sa NEprekladá na [] — cron by vyprázdnenú verziu uložil do cache.
function gatherSheet() {
  return fetchSheetItems({ all: true });
}

// Rozdelí vlastné články na čerstvé (do MAX_AGE_HOURS) a staršie. Zoznam chodí
// zo sheets.js zoradený od najnovšieho, takže obe časti si poradie zachovajú.
function splitByAge(own) {
  const cutoff = Date.now() - MAX_AGE_HOURS * 60 * 60 * 1000;
  const fresh = [];
  const stale = [];
  for (const it of own) {
    (new Date(it.pubDate).getTime() >= cutoff ? fresh : stale).push(it);
  }
  return { fresh, stale };
}

function roundRobin(lists) {
  const out = [];
  let added = true;
  while (out.length < MAX_ITEMS && added) {
    added = false;
    for (const list of lists) {
      if (list.length) { out.push(list.shift()); added = true; }
      if (out.length >= MAX_ITEMS) break;
    }
  }
  return out;
}

// RSS agregácia (cudzie médiá) je povolená pre Slovensko, Šport a Svet.
// Ekonomiku môže dopĺňať registrovaný odber TASR.
const RSS_KATEGORIE = new Set(["slovensko", "sport", "svet"]);

// Poradie: čerstvé vlastné → RSS (len povolené kategórie) → (len ak by sekcia
// bola tenká) staršie vlastné.
//
// Staršie vlastné idú AŽ NA KONIEC a len keď ich treba. Keby sa dopĺňali vždy a
// navrch, tak v športe by nad dnešným RSS visel vlastný článok starý aj 100+ h
// — overené pri teste 2026-08-10. Slovensko, Šport a Svet dopĺňajú RSS;
// krypto/ai/ekonomika stoja výhradne na vlastnej produkcii.
//
// Súčasní volajúci sem "all" neposielajú (buildPayload aj buildAll idú po
// kategóriách cez CAT_ORDER), takže hranica vychádza vždy per sekcia.
function combineCategory(rss, own, category) {
  const o = own.filter(i => !i.cryptoBrief && (category === "all" || i.category === category));
  const r = rss.filter((i) => (category === "all" || i.category === category) &&
    (RSS_KATEGORIE.has(i.category) || (i.category === "ekonomika" && i.tasrPreview)));
  const { fresh, stale } = splitByAge(o);
  const base = [...fresh, ...r];
  if (base.length >= MIN_SECTION_ITEMS) return base;
  return [...base, ...stale.slice(0, MIN_SECTION_ITEMS - base.length)];
}

function sectionItems(items, own, category) {
  const regular = items.slice(0, MAX_ITEMS);
  if (category !== 'krypto') return regular;
  return [...regular, ...own.filter(item => item.cryptoBrief).slice(0, 6)];
}

async function buildPayload(category = "all") {
  // Núdzová cesta (prázdna cache): radšej samotné RSS než nič.
  const [rss, own] = await Promise.all([gatherRss(category), gatherSheet().catch(() => [])]);
  let items;
  if (category === 'zahady') {
    items = own.filter((item) => item.category === 'zahady').slice(0, MAX_ITEMS);
  } else if (category === "all") {
    const perCat = CAT_ORDER.map((cat) => combineCategory(rss, own, cat));
    items = roundRobin(perCat);
  } else {
    items = sectionItems(combineCategory(rss, own, category), own, category);
  }
  return { items, count: items.length, fetched: new Date().toISOString() };
}

async function buildAll() {
  const [rssAll, ownAll] = await Promise.all([gatherRss("all"), gatherSheet()]);
  const now = new Date().toISOString();
  const out = {};

  // Prepare small homepage HTML data during the existing refresh. Reading the
  // multi-megabyte CSV must not delay every uncached homepage request.
  const discoveryCounts = new Map();
  const discovery = ownAll.slice().sort((a, b) => Date.parse(b.pubDate) - Date.parse(a.pubDate))
    .filter(item => {
      if (item.cryptoBrief) return false;
      const count = discoveryCounts.get(item.category) || 0;
      if (count >= 20) return false;
      discoveryCounts.set(item.category, count + 1);
      return true;
    }).map(item => ({ id: item.id, title: item.title, perex: item.description,
      date: item.pubDate, category: item.category, imageUrl: item.image,
      imageCredit: item.imageCredit, mystery: item.mystery || {} }));
  out.discovery = { items: discovery, fetched: now };

  const perCat = {};
  for (const cat of CAT_ORDER) {
    const list = combineCategory(rssAll, ownAll, cat);
    perCat[cat] = list;
    const items = sectionItems(list, ownAll, cat);
    out[cat] = { items, count: items.length, fetched: now };
  }

  const allItems = roundRobin(CAT_ORDER.map((cat) => [...perCat[cat]]));
  out.all = { items: allItems, count: allItems.length, fetched: now };

  // Evergreen sekcia "Krypto škola" — nadčasové vysvetlivky, nevypršia.
  // Vlastná záložka; zámerne NIE je v round-robin pre "all" (nezahlcuje homepage).
  const skola = ownAll.filter((i) => i.category === "krypto-skola");
  out["krypto-skola"] = { items: skola.slice(0, MAX_ITEMS), count: Math.min(skola.length, MAX_ITEMS), fetched: now };

  // Rovnaký evergreen vzor pre "Záhrada" — sezónne rady nevypršia, vlastná
  // stránka (zahrada.html), zámerne NIE je v CAT_ORDER (BIBLIA-ZAHRADA.md
  // kapitola 9: hlavná stránka radí podľa MAX_AGE_HOURS a rotácie, čo by
  // záhradný článok o pár dní zhodilo dole, hoci má hodnotu ešte mesiac).
  const zahrada = ownAll.filter((i) => i.category === "zahrada");
  out["zahrada"] = { items: zahrada.slice(0, MAX_ITEMS), count: Math.min(zahrada.length, MAX_ITEMS), fetched: now };

  // Rovnaký vzor pre "Horoskop" — vlastná stránka (horoskop.html), zámerne
  // NIE je v CAT_ORDER (nie je to spravodajstvo, na hlavnej dostáva len
  // 1 teaser kartu, nie miešanie do "all"). Na rozdiel od Záhrady/Krypto
  // školy TU obsah nie je skutočne evergreen — je to 1 článok/deň a starý
  // horoskop je zajtra nesprávny. To ale rieši horoskop.html (zoberie len
  // items[0], najnovší) a MAX_AGE_HOURS orezanie tu netreba, lebo sheet
  // items sú aj tak zoradené najnovšie prvé (sheets.js).
  const horoskop = ownAll.filter((i) => i.category === "horoskop");
  out["horoskop"] = { items: horoskop.slice(0, MAX_ITEMS), count: Math.min(horoskop.length, MAX_ITEMS), fetched: now };

  // Rovnaký evergreen vzor ako Záhrada — recept nevyprší, vlastná stránka
  // (recepty.html), zámerne NIE je v CAT_ORDER (rovnaký dôvod ako Záhrada:
  // MAX_AGE_HOURS/rotácia by starší, stále platný recept zhodili dole).
  const recepty = ownAll.filter((i) => i.category === "recepty");
  out["recepty"] = { items: recepty.slice(0, MAX_ITEMS), count: Math.min(recepty.length, MAX_ITEMS), fetched: now };

  const zahady = ownAll.filter((i) => i.category === "zahady");
  out["zahady"] = { items: zahady.slice(0, MAX_ITEMS), count: Math.min(zahady.length, MAX_ITEMS), fetched: now };

  return out;
}

module.exports = { buildPayload, buildAll, gatherRss };
