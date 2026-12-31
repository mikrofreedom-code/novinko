const test = require('node:test');
const assert = require('node:assert/strict');
const { parse } = require('../assets/ai-article');

const reply = `Tu je článok:
\`\`\`
**TITULOK:** Bitcoin v roku 2026
PEREX: Krátke zhrnutie.
RUBRIKA: Krátko z krypta
ZDROJ: Európska komisia
ODKAZ: [komisia](https://ec.europa.eu/x).
TEXT:
## Úvod

Prvý **odsek** ([reuters.com](https://reuters.com/a)). Pozri [správu](https://example.org)【1†zdroj】

Zdroj: toto ostáva v texte.
POZNÁMKY:
ZDROJ: https://example.org
Prompt na obrázok: minca
\`\`\``;

test('splits the reply into form fields and removes chat leftovers', () => {
  const a = parse(reply);
  assert.equal(a.headline, 'Bitcoin v roku 2026');
  assert.equal(a.category, 'krypto-kratko');
  assert.equal(a.source, 'Európska komisia');
  assert.equal(a.sourceUrl, 'https://ec.europa.eu/x');
  assert.equal(a.text, 'Úvod\n\nPrvý odsek. Pozri správu\n\nZdroj: toto ostáva v texte.');
  assert.match(a.notes, /ZDROJ: https:\/\/example\.org\nPrompt na obrázok: minca/);
});

test('unknown category stays empty and incomplete replies are refused', () => {
  assert.equal(parse('TITULOK: A\nRUBRIKA: Móda\nTEXT:\nB').category, '');
  assert.throws(() => parse('Ahoj, tu je nejaký text.'));
});
