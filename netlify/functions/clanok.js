// Servíruje INDEXOVATEĽNÚ stránku článku na /clanok/<slug>-<id>.
// Prepis adresy nastavuje netlify.toml ([[redirects]] so status 200).
//
// Odpoveď sa cachuje na CDN (s-maxage), takže opakované návštevy funkciu ani
// nespustia — pri 15 kreditoch za deploy je toto rádovo lacnejšia cesta ako
// generovanie stránok pri builde. Podrobnosti v netlify/lib/clanok-render.js.

const { renderClanok, renderNenajdene, renderUnavailable, clanokUrl } = require("../lib/clanok-render");
const { loadSheetArticles, loadFromSnapshot } = require("../lib/article-snapshot");
const { connect } = require("../lib/store");
const { selectRelated } = require("../../assets/related-articles");

const HTML = { "Content-Type": "text/html; charset=utf-8" };
// Prehliadač sa vždy spýta CDN. CDN drží hotovú stránku hodinu (durable =
// spoločná pre všetky uzly) a deň smie servírovať starú, kým ju obnovuje.
// Cena: oprava v hárku sa na webe prejaví neskôr.
const CACHE = {
  "Cache-Control": "public, max-age=0, must-revalidate",
  "Netlify-CDN-Cache-Control": "public, durable, max-age=3600, stale-while-revalidate=86400",
  "Netlify-Vary": "query=id",
};
// Pod limitom funkcie (30 s), aby zaseknuté sťahovanie skončilo riadnym 503.
const SHEET_TIMEOUT_MS = 20000;

// Z /clanok/nejaky-slug-178663738626001 vytiahni koncové číselné id.
function idZCesty(path) {
  const posledny = String(path || "").split("/").filter(Boolean).pop() || "";
  const bezPripony = posledny.replace(/\.html$/, "");
  const m = bezPripony.match(/(\d{6,})$/);
  return m ? m[1] : null;
}

function stranka(clanok, kandidati) {
  const dalsie = selectRelated(clanok, kandidati)
    .map((c) => ({ title: c.title, url: clanokUrl(c), date: c.date, category: c.category }));
  return {
    statusCode: 200,
    headers: { ...HTML, ...CACHE },
    body: renderClanok(clanok, dalsie),
  };
}

exports.handler = async (event) => {
  const id = idZCesty(event.path)
    || (event.queryStringParameters && event.queryStringParameters.id);

  if (!id) {
    return { statusCode: 404, headers: HTML, body: renderNenajdene() };
  }

  // Rýchla cesta: pripravené dáta z Blobs (plní ich refresh-feeds).
  connect(event);
  let pripravene = null;
  try { pripravene = await loadFromSnapshot(id); }
  catch (e) { console.error("[clanok] pripravené dáta sa nedajú načítať:", e.message); }
  if (pripravene?.fresh) return stranka(pripravene.article, pripravene.related);

  // Nový článok alebo staré dáta: rozhoduje hárok. Len on smie povedať 404.
  let clanky;
  try {
    clanky = await loadSheetArticles(SHEET_TIMEOUT_MS);
  } catch (e) {
    console.error("[clanok] hárok sa nedá načítať:", e.message);
    if (pripravene) return stranka(pripravene.article, pripravene.related);
    // 503 a nie 404 — Google pri 404 adresu z indexu vyhodí, pri 503 sa vráti.
    return { statusCode: 503, headers: { ...HTML, "Retry-After": "300", "Cache-Control": "no-store" },
      body: renderUnavailable("", null) };
  }

  const clanok = clanky.find((c) => c.id === id);
  if (!clanok) {
    return { statusCode: 404, headers: HTML, body: renderNenajdene() };
  }
  return stranka(clanok, clanky);
};
