// Prepared article data in Netlify Blobs, so one article page does not have to
// download and parse the whole Sheet export (10 MB and growing).
//
// The 10-minute refresh splits the articles into small shards and writes only
// those that changed. The Sheet stays the source of truth: anything missing or
// old here is read from it instead.
const { createHash } = require('node:crypto');
const { SHEET_CSV_URL } = require('./config');
const { splitCSVRecords, parseCSVLine } = require('./csv');
const { parseMeta } = require('./zahady');
const store = require('./store');

const SHARDS = 64;
const RELATED_PER_CATEGORY = 150;
const MAX_SNAPSHOT_AGE_MS = 2 * 60 * 60 * 1000;
const META_KEY = 'article-meta';
const RELATED_KEY = 'article-related';
const shardKey = n => `article-shard-${n}`;
const shardOf = id => createHash('sha1').update(String(id)).digest()[0] % SHARDS;
const hash = value => createHash('sha1').update(JSON.stringify(value)).digest('hex');

async function loadSheetArticles(timeoutMs) {
  const response = await fetch(SHEET_CSV_URL, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return splitCSVRecords(await response.text()).slice(1).map(line => {
    const [id, title, perex, content, source, date, category, imageUrl, imageCredit, meta] = parseCSVLine(line);
    if (!id || !title) return null;
    return { id, title, perex, content, source, date, category, imageUrl, imageCredit,
      mystery: category === 'zahady' ? parseMeta(meta) : {},
      ...(category === 'zahrada' && parseMeta(meta).diy ? { diy: parseMeta(meta).diy } : {}) };
  }).filter(Boolean);
}

// Candidates for "read next": only the newest of each section, without bodies.
function relatedIndex(articles) {
  const counts = new Map();
  return articles.slice().sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0))
    .filter(article => {
      const count = counts.get(article.category) || 0;
      counts.set(article.category, count + 1);
      return count < RELATED_PER_CATEGORY;
    }).map(({ id, title, perex, date, category, mystery }) => ({ id, title, perex, date, category,
      mystery: { slug: mystery?.slug, subcategory: mystery?.subcategory } }));
}

async function saveSnapshot(articles, now = Date.now()) {
  if (!articles.length) throw new Error('prázdny export článkov');
  const previous = await store.loadNews(META_KEY);
  // A cut-off export must not remove articles from the snapshot.
  if (previous?.count && articles.length < previous.count * 0.9) {
    throw new Error(`export má len ${articles.length} z ${previous.count} článkov`);
  }
  const shards = Array.from({ length: SHARDS }, () => ({}));
  for (const article of articles) {
    const shard = shards[shardOf(article.id)];
    if (!shard[article.id]) shard[article.id] = article;
  }
  const hashes = shards.map(hash);
  const changed = hashes.map((value, n) => (previous?.hashes?.[n] === value ? null : n)).filter(n => n !== null);
  await Promise.all(changed.map(n => store.saveNews(shardKey(n), shards[n])));
  const related = relatedIndex(articles);
  const relatedHash = hash(related);
  if (previous?.relatedHash !== relatedHash) await store.saveNews(RELATED_KEY, related);
  // Written last: a failed run leaves the old hashes, so it is repeated next time.
  await store.saveNews(META_KEY, { fetched: now, count: articles.length, hashes, relatedHash });
  return { count: articles.length, changed: changed.length };
}

// Returns null when the snapshot cannot answer; the caller then reads the Sheet.
async function loadFromSnapshot(id, now = Date.now()) {
  const [meta, shard, related] = await Promise.all(
    [META_KEY, shardKey(shardOf(id)), RELATED_KEY].map(key => store.loadNews(key)));
  const article = shard?.[id];
  if (!meta || !article || !Array.isArray(related)) return null;
  return { article, related, fresh: now - meta.fetched <= MAX_SNAPSHOT_AGE_MS };
}

module.exports = { loadSheetArticles, saveSnapshot, loadFromSnapshot, shardOf, SHARDS, MAX_SNAPSHOT_AGE_MS };
