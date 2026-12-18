// Cron (každých 10 min): stiahne RSS + vlastné články a uloží HOTOVÉ
// spravodajstvo do Netlify Blobs. Vďaka tomu fetch-rss nič nesťahuje naživo.
// Keď buildAll zlyhá, neuloží sa nič — web ďalej servíruje poslednú dobrú verziu.
const { buildAll } = require("../lib/build");
const { saveNews, connect } = require("../lib/store");
const { CATS } = require("../lib/config");
const { loadSheetArticles, saveSnapshot } = require("../lib/article-snapshot");

exports.handler = async (event) => {
  connect(event);
  try {
    const all = await buildAll();
    let saved = 0;
    for (const cat of [...CATS, 'discovery']) {
      if (all[cat]) {
        await saveNews(cat, all[cat]);
        saved += 1;
      }
    }
    // Dáta pre stránky článkov. Vlastný try: ich zlyhanie nesmie pokaziť správy.
    let articles = null;
    try { articles = await saveSnapshot(await loadSheetArticles(15000)); }
    catch (e) { console.error("[refresh-feeds] dáta článkov ponechané bez zmeny:", e.message); }
    return { statusCode: 200, body: JSON.stringify({ ok: true, saved, articles, fetched: new Date().toISOString() }) };
  } catch (e) {
    console.error("[refresh-feeds] cache ponechaná bez zmeny:", e.message);
    return { statusCode: 500, body: JSON.stringify({ ok: false, error: e.message }) };
  }
};
