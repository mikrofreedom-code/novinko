// Zostavenie riadku pre hárok "articles" (stĺpce A:J). Zdieľané medzi
// telegram-webhook.js (schválené články z novinko-redakcia) a
// manual-publish.js (ručne pridané články cez formulár).
// Rovnaký formát ako novinko-redakcia/lib/_shared/sheets.js articleToRow
// (A:id, B:titulok, C:perex, D:telo, E:zdroj|link, F:dátum, G:kategória,
//  H:obrázok, I:zdroj obrázka, J:metadáta Záhad).
const PARAGRAPH_DELIM = "¶¶";

// Text sa v hárku ukladá s ¶¶ medzi odsekmi — skutočný nový riadok by rozbil
// CSV riadok, z ktorého web číta.
//
// Prečo je tu tá vetva s jednoduchým riadkom (2026-08-14): pôvodne sa delilo
// LEN na `\n{2,}`, teda na prázdny riadok. Writer tak píše, ale človek vo
// formulári stlačí Enter raz — a riadok nižšie mu jednoduchý `\n` premenil na
// medzeru, takže celý článok skončil ako jeden blok textu. Stalo sa to štyrom
// ručne publikovaným článkom (4 000 znakov v jednom odseku).
//
// Poradie je zámerné: keď text obsahuje prázdne riadky, delíme podľa nich
// a jednoduché zalomenia vnútri odseku sa správne zlepia. Až keď žiadny
// prázdny riadok nie je, berieme jednoduché zalomenie ako koniec odseku.
function paragraphsToCell(body) {
  const text = String(body || "").replace(/\r\n?/g, "\n");
  if (/^\s*\|.*\|\s*$/m.test(text)) {
    return text.split("\n").map(line => line.trim()).filter(Boolean).join(` ${PARAGRAPH_DELIM} `);
  }
  const oddelovac = /\n{2,}/.test(text) ? /\n{2,}/ : /\n+/;
  return text
    .split(oddelovac).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean)
    .join(` ${PARAGRAPH_DELIM} `);
}

let _counter = 0;
function uniqueId() { _counter += 1; return `${Date.now()}${String(_counter).padStart(2, "0")}`; }

// publishAt (voliteľné): ISO dátum pre stĺpec F namiesto "teraz". Používa
// manual-publish.js pri naplánovanom článku — riadok sa zostaví celý hneď pri
// odoslaní formulára, ale F má niesť ČAS ZVEREJNENIA (kedy sa má tváriť ako
// nový), nie čas, keď bol napísaný. Inak by pri skutočnom zápise o pár hodín/
// dní neskôr vyzeral hneď ako starý článok (vek sa počíta z F).
function articleToRow(article, category, publishAt) {
  const first = (article.sources || [])[0] || {};
  return [
    uniqueId(),
    article.headline,
    article.perex || "",
    paragraphsToCell(article.body),
    `${first.name || "—"} | ${first.url || ""}`,
    publishAt ? new Date(publishAt).toISOString() : new Date().toISOString(),
    article.category || category || "krypto",
    article.image_url || "",
    article.image_credit || "",   // I: zdroj obrázka (len pri vlastnej fotke)
    article.category === "zahady" ? JSON.stringify(article.mystery || {})
      : article.category === "krypto" && article.cryptoBrief ? JSON.stringify({ cryptoBrief: true }) : "",
  ];
}

module.exports = { paragraphsToCell, uniqueId, articleToRow };
