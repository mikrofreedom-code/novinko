const test = require('node:test');
const assert = require('node:assert/strict');
const { renderBlocks, imageMarkup, stripImages } = require('../assets/article-links');

const URL = 'https://abc.supabase.co/storage/v1/object/public/article-images/manual/foto-1.webp';

test('an image between paragraphs becomes a figure with its caption', () => {
  const html = renderBlocks(`Prvý.¶¶${imageMarkup('Záhon [2] · Foto: Novinko', URL)}¶¶Druhý.`);
  assert.match(html, /<p>Prvý\.<\/p>\n<figure[^>]*><img src="https:\/\/abc[^"]+foto-1\.webp" alt="Záhon \[2\] · Foto: Novinko"/);
  assert.match(html, /<figcaption class="img-credit">Záhon \[2\] · Foto: Novinko<\/figcaption><\/figure>\n<p>Druhý\.<\/p>/);
});

test('an image typed inside a sentence still gets its own block', () => {
  const html = renderBlocks(`Pred ${imageMarkup('', URL)} po.`);
  assert.match(html, /<p>Pred<\/p>\n<figure.*<\/figure>\n<p>po\.<\/p>/);
  assert.doesNotMatch(html, /figcaption/);
});

test('foreign and unsafe addresses are never turned into images', () => {
  for (const bad of ['https://example.com/a.jpg', 'javascript:alert(1)', `${URL}" onerror="x`]) {
    assert.doesNotMatch(renderBlocks(`![x](${bad})`), /<img/);
    assert.throws(() => imageMarkup('x', bad));
  }
  assert.doesNotMatch(renderBlocks(imageMarkup('"><script>', URL)), /<script>/);
});

test('markup is removed from plain-text uses', () => {
  assert.equal(stripImages(`a ${imageMarkup('popis', URL)} b`).replace(/\s+/g, ' '), 'a b');
});
