const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { checkArticle } = require('../netlify/lib/article-check');
const { renderNenajdene, renderUnavailable, renderClanok } = require('../netlify/lib/clanok-render');
const { handler } = require('../netlify/functions/clanok');

const article = { id: '179000000000001', title: 'Titulok', perex: 'Perex', content: 'Text',
  source: '', date: '2026-12-01T10:00:00.000Z', category: 'ai', imageUrl: '', mystery: {} };

test('publikovanie odmietne interné poznámky a príliš dlhý titulok', () => {
  assert.equal(checkArticle({ headline: 'Bežný titulok', perex: 'p', text: 't' }), null);
  assert.ok(checkArticle({ headline: 'a'.repeat(201), text: 't' }));
  assert.ok(checkArticle({ headline: 'Prvý\nDruhý', text: 't' }));
  assert.ok(checkArticle({ headline: 'T', text: 'x Prompt na obrázok: y' }));
  assert.ok(checkArticle({ headline: 'T', perex: 'Zdroje pre redaktora: y', text: 't' }));
});

test('chybové stránky majú noindex a nemajú canonical', () => {
  for (const html of [renderNenajdene(), renderUnavailable('', null)]) {
    assert.match(html, /name="robots" content="noindex, follow"/);
    assert.doesNotMatch(html, /rel="canonical"/);
  }
});

test('stránka článku má ikony, canonical a Twitter Card', () => {
  const html = renderClanok(article);
  for (const part of [/rel="icon" href="\/favicon\.ico"/, /rel="canonical"/, /name="twitter:card"/]) assert.match(html, part);
  for (const file of ['favicon.ico', 'assets/icon-96.png', 'assets/icon-512.png', 'assets/apple-touch-icon.png']) {
    assert.ok(fs.existsSync(file), file);
  }
});

test('výpadok hárku vracia 503 bez cache, úspech má durable cache', async () => {
  const original = global.fetch;
  try {
    global.fetch = async () => { throw new Error('timeout'); };
    const failed = await handler({ path: '/clanok/x-179000000000001' });
    assert.equal(failed.statusCode, 503);
    assert.equal(failed.headers['Cache-Control'], 'no-store');
    global.fetch = async () => ({ ok: true, text: async () =>
      'id,title,perex,content,source,date,category\n179000000000001,Titulok,Perex,Text,,2026-12-01T10:00:00.000Z,ai' });
    const ok = await handler({ path: '/clanok/x-179000000000001' });
    assert.equal(ok.statusCode, 200);
    assert.match(ok.headers['Netlify-CDN-Cache-Control'], /durable/);
  } finally { global.fetch = original; }
});
