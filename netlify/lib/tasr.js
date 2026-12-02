const { decodeEntities, safeLink, stripHtml } = require("./rss");

const TASR_URL = "https://www.teraz.sk/xml-verejnost";
const TASR_SOURCE = "TASR / Teraz.sk";
const CATEGORIES = new Map([
  ["Slovensko", "slovensko"],
  ["Regióny", "slovensko"],
  ["Zahraničie", "svet"],
  ["Šport", "sport"],
  ["Ekonomika", "ekonomika"],
]);

function terazUrl(value, hostPattern, pathPattern) {
  const link = safeLink(decodeEntities(value));
  if (!link) return "";
  try {
    const url = new URL(link);
    if (url.protocol === "https:" && !url.username && !url.password && !url.port &&
        hostPattern.test(url.hostname) && pathPattern.test(url.pathname)) return url.href;
  } catch {
    return "";
  }
  return "";
}

function plainText(value) {
  return decodeEntities(stripHtml(value.replace(/<br\b[^>]*>|<\/p>/gi, " "))).replace(/\s+/g, " ").trim();
}

function parseTasr(xml) {
  const items = new Map();
  for (const [, item] of xml.matchAll(/<NewsItem\b[^>]*>([\s\S]*?)<\/NewsItem>/g)) {
    const content = [...item.matchAll(/<DataContent>\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*<\/DataContent>/g)];
    const metadata = item.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
    if (!/<Status\s+FormalName="Usable"/.test(metadata) || content.length !== 1) continue;

    const subject = metadata.match(/<Subject\s+FormalName="([^"]+)"/)?.[1];
    const category = CATEGORIES.get(subject);
    const title = plainText(metadata.match(/<HeadLine\b[^>]*>([^<]*)<\/HeadLine>/)?.[1] || "");
    const link = terazUrl(metadata.match(/<OriginalURL>([^<]*)<\/OriginalURL>/)?.[1],
      /^(?:www\.)?teraz\.sk$/, /\/\d+-clanok\.html$/);
    const rawDate = metadata.match(/<FirstCreated>(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})([+-]\d{2})(\d{2})<\/FirstCreated>/);
    const date = rawDate && new Date(
      `${rawDate[1]}-${rawDate[2]}-${rawDate[3]}T${rawDate[4]}:${rawDate[5]}:${rawDate[6]}${rawDate[7]}:${rawDate[8]}`
    );
    const body = content[0][1].match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || "";
    const description = plainText(body).replace(/\s*Informáciu poskytol portál\s+TERAZ\.sk\s*$/i, "").trim();
    if (!category || !title || !link || !description || !date || !Number.isFinite(date.getTime())) continue;

    const imageHref = metadata.match(/<ContentItem\s+Href="([^"]+)"[^>]*>\s*<MediaType\s+FormalName="Image"/)?.[1];
    const image = terazUrl(imageHref, /^(?:www\d*\.)?teraz\.sk$/, /^\/usercontent\/photos\//);
    items.set(link, { title, link, description, pubDate: date.toISOString(), image, source: TASR_SOURCE, category, tasrPreview: true });
  }
  return [...items.values()];
}

module.exports = { parseTasr, TASR_URL, TASR_SOURCE };
