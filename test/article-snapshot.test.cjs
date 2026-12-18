const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../netlify/lib/store');

const blobs = new Map();
let writes = [];
store.saveNews = async (key, data) => { writes.push(key); blobs.set(key, JSON.parse(JSON.stringify(data))); };
store.loadNews = async key => blobs.get(key) ?? null;

const snapshot = require('../netlify/lib/article-snapshot');
const { handler } = require('../netlify/functions/clanok');

const make = n => ({ id: String(179000000000000 + n), title: `Bitcoin správa ${n}`, perex: 'Perex', content: `Telo ${n}`,
  source: '', date: new Date(Date.UTC(2026, 10, 1) + n * 60000).toISOString(), category: 'krypto', imageUrl: '', mystery: {} });
const articles = Array.from({ length: 400 }, (_, n) => make(n));
const csv = rows => ['id,title,perex,content,source,date,category',
  ...rows.map(a => [a.id, a.title, a.perex, a.content, a.source, a.date, a.category].join(','))].join('\n');
const request = a => handler({ path: `/clanok/x-${a.id}` });
const original = global.fetch;
let fetches = 0;
const sheet = rows => { global.fetch = async () => { fetches++; return { ok: true, text: async () => csv(rows) }; }; };
const sheetDown = () => { global.fetch = async () => { fetches++; throw new Error('down'); }; };

test.beforeEach(() => { blobs.clear(); writes = []; fetches = 0; sheetDown(); });
test.after(() => { global.fetch = original; });

test('zapíše len zmenené časti', async () => {
  await snapshot.saveSnapshot(articles);
  writes = [];
  assert.equal((await snapshot.saveSnapshot(articles)).changed, 0);
  assert.deepEqual(writes, ['article-meta']);
  const fixed = articles.map((a, n) => (n === 5 ? { ...a, content: 'Opravené' } : a));
  writes = [];
  assert.equal((await snapshot.saveSnapshot(fixed)).changed, 1);
});

test('orezaný export neprepíše dobré dáta', async () => {
  await snapshot.saveSnapshot(articles);
  await assert.rejects(snapshot.saveSnapshot(articles.slice(0, 100)));
  await assert.rejects(snapshot.saveSnapshot([]));
});

test('článok z pripravených dát nesiaha na hárok, aj starší mimo zoznamu súvisiacich', async () => {
  await snapshot.saveSnapshot(articles);
  const response = await request(articles[0]);
  assert.equal(response.statusCode, 200);
  assert.match(response.body, /Telo 0/);
  assert.match(response.body, /Pokračujte v čítaní/);
  assert.equal(fetches, 0);
});

test('nový článok sa prečíta z hárku a neznámy je 404', async () => {
  await snapshot.saveSnapshot(articles);
  const fresh = make(1000);
  sheet([...articles, fresh]);
  assert.match((await request(fresh)).body, /Telo 1000/);
  assert.equal((await request(make(2000))).statusCode, 404);
});

test('pri starých dátach má prednosť hárok, pri jeho výpadku poslúžia dáta', async () => {
  await snapshot.saveSnapshot(articles, Date.now() - snapshot.MAX_SNAPSHOT_AGE_MS - 1000);
  assert.match((await request(articles[1])).body, /Telo 1/);
  sheet(articles.map((a, n) => (n === 1 ? { ...a, content: 'Oprava' } : a)));
  assert.match((await request(articles[1])).body, /Oprava/);
  sheetDown();
  assert.equal((await request(make(3000))).statusCode, 503);
});
