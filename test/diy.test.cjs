const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { validateGuide, renderGuide, totalCost } = require('../netlify/lib/diy');
const sample = () => JSON.parse(fs.readFileSync('content/diy/vyvyseny-zahon.json', 'utf8'));

test('ukážkový návod je platný a vykreslí sa s noindex', () => {
  assert.deepEqual(validateGuide(sample()), []);
  const html = renderGuide(sample());
  assert.match(html, /noindex, follow/);
  assert.match(html, /Spolu/);
  assert.equal((html.match(/<li><h3>/g) || []).length, 8);
});

test('prázdne bloky sa nezobrazia', () => {
  const html = renderGuide({ type: 'DIY_GUIDE', title: 'T', intro: 'Ú', steps: [{ title: 'K', text: 'P' }] });
  for (const heading of ['Materiál', 'Náradie', 'Technické nákresy', 'Zdroje']) assert.doesNotMatch(html, new RegExp(`<h2>${heading}</h2>`));
  assert.doesNotMatch(html, /diy-facts/);
});

test('súčet sa neukáže, keď niektorá cena chýba', () => {
  assert.equal(totalCost([{ price: 1 }, {}]), null);
  assert.equal(totalCost([{ price: 1 }, { price: 2 }]), 3);
});

test('neplatné údaje a cudzie obrázky neprejdú, text sa escapuje', () => {
  assert.ok(validateGuide(null).length);
  assert.ok(validateGuide({ ...sample(), steps: [] }).length);
  for (const src of ['javascript:alert(1)', 'https://example.com/a.png', '/assets/diy/../x.svg']) {
    assert.ok(validateGuide({ ...sample(), hero: { src, alt: 'a' } }).length, src);
  }
  const html = renderGuide({ ...sample(), title: '<script>x</script>' });
  assert.doesNotMatch(html, /<script>x/);
});

test('zverejnený návod je indexovateľný a vykreslí sa cez stránku článku', () => {
  const { renderClanok } = require('../netlify/lib/clanok-render');
  const diy = sample();
  const article = { id: '179000000000001', title: diy.title, perex: diy.intro, content: 'x', source: 'Novinko |',
    date: '2026-12-20T10:00:00.000Z', category: 'zahrada', imageUrl: diy.cardImage, mystery: {}, diy };
  const html = renderClanok(article);
  assert.match(html, /max-image-preview:large/);
  assert.match(html, /rel="canonical" href="https:\/\/novinko\.sk\/clanok\/ako-si-vyrobit-vyvyseny-zahon-179000000000001"/);
  assert.match(html, /"@type":"HowTo"/);
  assert.match(html, /diy-steps/);
  assert.doesNotMatch(renderClanok({ ...article, diy: { type: 'x' } }), /diy-steps/);
  assert.ok(fs.existsSync(diy.cardImage.replace('https://novinko.sk/', '')));
});

test('pätička má všetky profily a zdieľanie nesie označenie siete', () => {
  const { renderClanok } = require('../netlify/lib/clanok-render');
  const html = renderClanok({ id: '179000000000002', title: 'T', perex: 'P', content: 'x', source: 'N |', date: '2026-12-20T10:00:00.000Z', category: 'ai', mystery: {} });
  for (const url of ['instagram.com/novinko.sk', 'facebook.com/profile.php?id=61594225295172', 'tiktok.com/@novinko.sk', 'x.com/novinkosk']) assert.match(html, new RegExp(url.replace(/[.@/?]/g, '\\$&')));
  for (const network of ['facebook', 'x', 'whatsapp', 'telegram']) assert.match(html, new RegExp(`utm_source%3D${network}%26utm_medium%3Dsocial`));
  assert.match(require('../netlify/lib/site-identity').siteIdentityJsonLd(), /instagram\.com\/novinko\.sk/);
});
