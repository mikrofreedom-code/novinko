// Stops editor-only notes and a pasted article body from being published as a headline.
const INTERNAL = /Zdroje pre redaktora|Prompt na obr[áa]zok/i;
const MAX_HEADLINE = 200;

function checkArticle({ headline, perex, text }) {
  const title = String(headline || '').trim();
  if (title.length > MAX_HEADLINE || /[\r\n]/.test(title)) {
    return `titulok je príliš dlhý (najviac ${MAX_HEADLINE} znakov) alebo má viac riadkov`;
  }
  if ([title, perex, text].some(value => INTERNAL.test(String(value || '')))) {
    return 'text obsahuje interné poznámky (Zdroje pre redaktora / Prompt na obrázok)';
  }
  return null;
}

module.exports = { checkArticle, MAX_HEADLINE };
