// Servíruje INDEXOVATEĽNÚ stránku článku na /clanok/<slug>-<id>.
// Prepis adresy nastavuje netlify.toml ([[redirects]] so status 200).
//
// Odpoveď sa cachuje na CDN (s-maxage), takže opakované návštevy funkciu ani
// nespustia — pri 15 kreditoch za deploy je toto rádovo lacnejšia cesta ako
// generovanie stránok pri builde. Podrobnosti v netlify/lib/clanok-render.js.

const { SHEET_CSV_URL } = require("../lib/config");
const { parseCSVLine, splitCSVRecords } = require("../lib/csv");
const { renderClanok, renderNenajdene, renderUnavailable, clanokUrl } = require("../lib/clanok-render");
const { parseMeta } = require("../lib/zahady");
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

exports.handler = async (event) => {
  const id = idZCesty(event.path)
    || (event.queryStringParameters && event.queryStringParameters.id);

  if (!id) {
    return { statusCode: 404, headers: HTML, body: renderNenajdene() };
  }

  let riadky;
  try {
    const res = await fetch(SHEET_CSV_URL, { signal: AbortSignal.timeout(SHEET_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    riadky = splitCSVRecords(await res.text()).slice(1);
  } catch (e) {
    console.error("[clanok] hárok sa nedá načítať:", e.message);
    // 503 a nie 404 — Google pri 404 adresu z indexu vyhodí, pri 503 sa vráti.
    return { statusCode: 503, headers: { ...HTML, "Retry-After": "300", "Cache-Control": "no-store" },
      body: renderUnavailable("", null) };
  }

  const clanky = riadky.map((line) => {
    const [cid, title, perex, content, source, date, category, imageUrl, imageCredit, metaCell] = parseCSVLine(line);
    if (!cid || !title) return null;
    return { id: cid, title, perex, content, source, date, category, imageUrl, imageCredit,
      mystery: category === 'zahady' ? parseMeta(metaCell) : {} };
  }).filter(Boolean);

  const clanok = clanky.find((c) => c.id === id);
  if (!clanok) {
    return { statusCode: 404, headers: HTML, body: renderNenajdene() };
  }

  const dalsie = selectRelated(clanok, clanky)
    .map((c) => ({ title: c.title, url: clanokUrl(c), date: c.date, category: c.category }));

  return {
    statusCode: 200,
    headers: { ...HTML, ...CACHE },
    body: renderClanok(clanok, dalsie),
  };
};
