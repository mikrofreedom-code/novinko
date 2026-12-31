// DIY guides ("Urob si sám"): one JSON document -> validation -> article page.
// Every block except the basics is optional; empty blocks are not rendered.
const { renderPage, esc } = require('./clanok-render');
const { formatArticleDate } = require('../../assets/article-date');

const DIFFICULTY = { 'lahke': 'Ľahké', 'stredne': 'Stredne náročné', 'narocne': 'Náročné' };
const IMAGE = /^\/assets\/diy\/[a-z0-9/_-]+\.(svg|png|webp|jpg)$|^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/[A-Za-z0-9/_.-]+\.(png|webp|jpg)$/;

const text = value => typeof value === 'string' && value.trim().length > 0;
const list = value => (Array.isArray(value) ? value : []);

function validateGuide(guide) {
  const errors = [];
  if (!guide || typeof guide !== 'object') return ['Súbor neobsahuje objekt návodu.'];
  if (guide.type !== 'DIY_GUIDE') errors.push('type musí byť "DIY_GUIDE".');
  for (const [key, label] of [['title', 'nadpis'], ['intro', 'úvod']]) {
    if (!text(guide[key])) errors.push(`Chýba ${label} (${key}).`);
  }
  if (guide.difficulty && !DIFFICULTY[guide.difficulty]) errors.push(`difficulty musí byť: ${Object.keys(DIFFICULTY).join(', ')}.`);
  if (!list(guide.steps).length) errors.push('Chýbajú pracovné kroky (steps).');
  list(guide.steps).forEach((step, i) => {
    if (!text(step?.title) || !text(step?.text)) errors.push(`Krok ${i + 1}: chýba title alebo text.`);
  });
  list(guide.materials).forEach((item, i) => {
    if (!text(item?.name) || !(item.quantity > 0) || !text(item?.unit)) errors.push(`Materiál ${i + 1}: chýba name, quantity alebo unit.`);
    if (item?.price != null && !(item.price >= 0)) errors.push(`Materiál ${i + 1}: price musí byť nezáporné číslo.`);
  });
  const images = [guide.hero, ...list(guide.drawings), ...list(guide.steps).flatMap(step => list(step?.images))].filter(Boolean);
  for (const image of images) {
    if (!IMAGE.test(image.src || '')) errors.push(`Nepovolená adresa obrázka: ${image.src}`);
    if (!text(image.alt)) errors.push(`Obrázku ${image.src} chýba popis (alt).`);
  }
  for (const source of list(guide.sources)) {
    if (!text(source?.name) || !/^https:\/\//.test(source?.url || '')) errors.push('Každý zdroj potrebuje name a url (https://).');
  }
  return errors;
}

// Sum of line prices; null when any item has no price, so no partial total is shown.
function totalCost(materials) {
  const items = list(materials);
  if (!items.length || items.some(item => item.price == null)) return null;
  return items.reduce((sum, item) => sum + item.price, 0);
}

const eur = value => `${value.toLocaleString('sk-SK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\u00a0€`;
const figure = image => `<figure class="diy-figure"><a href="${esc(image.src)}" target="_blank" rel="noopener" title="Zväčšiť obrázok"><img src="${esc(image.src)}" alt="${esc(image.alt)}" loading="lazy"></a>${image.caption ? `<figcaption>${esc(image.caption)}</figcaption>` : ''}</figure>`;
const block = (title, body) => (body ? `<section class="diy-block"><h2>${title}</h2>${body}</section>` : '');
const bullets = items => (list(items).length ? `<ul>${items.map(item => `<li>${esc(item)}</li>`).join('')}</ul>` : '');
const paragraph = value => (text(value) ? `<p>${esc(value)}</p>` : '');

// Without options it renders a preview; with a published article an indexable page.
function renderGuide(guide, { article, url, dalsie = [], share = '' } = {}) {
  const errors = validateGuide(guide);
  if (errors.length) throw new Error(errors.join('\n'));
  const total = totalCost(guide.materials);
  const facts = [['Náročnosť', DIFFICULTY[guide.difficulty]], ['Čas práce', guide.duration],
    ['Náklady (materiál)', total == null ? null : `približne ${eur(total)}`], ['Rozmery', guide.dimensions]]
    .filter(([, value]) => value);
  const materials = list(guide.materials).length ? `<div class="article-table" tabindex="0"><table>
<thead><tr><th scope="col">Materiál</th><th scope="col">Množstvo</th><th scope="col">Cena</th></tr></thead>
<tbody>${guide.materials.map(m => `<tr><td>${esc(m.name)}</td><td>${esc(m.quantity.toLocaleString('sk-SK'))} ${esc(m.unit)}</td><td>${m.price == null ? '—' : eur(m.price)}</td></tr>`).join('')}</tbody>
${total == null ? '' : `<tfoot><tr><th scope="row" colspan="2">Spolu</th><td>${eur(total)}</td></tr></tfoot>`}</table></div>${guide.priceNote ? `<p class="diy-note">${esc(guide.priceNote)}</p>` : ''}` : '';
  const steps = `<ol class="diy-steps">${guide.steps.map(step => `<li><h3>${esc(step.title)}</h3><p>${esc(step.text)}</p>${list(step.images).map(figure).join('')}</li>`).join('')}</ol>`;
  const sources = list(guide.sources).length ? `<ul>${guide.sources.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener nofollow">${esc(s.name)}</a></li>`).join('')}</ul>` : '';

  const telo = `<div class="article-wrap diy">
  <a href="/zahrada.html" class="back-link">← Dom a záhrada</a>
  <p class="diy-kicker">Urob si sám</p>
  <h1 class="article-title">${esc(guide.title)}</h1>
  <p class="article-perex">${esc(guide.intro)}</p>
  ${guide.hero ? figure(guide.hero) : ''}
  ${facts.length ? `<dl class="diy-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
  ${block('Materiál', materials)}
  ${block('Náradie', bullets(guide.tools))}
  ${block('Technické nákresy', list(guide.drawings).map(figure).join(''))}
  ${block('Bezpečnosť', bullets(guide.safety))}
  ${block('Postup', steps)}
  ${block('Najčastejšie chyby', bullets(guide.mistakes))}
  ${block('Iné materiály a riešenia', bullets(guide.alternatives))}
  ${block('Údržba a životnosť', paragraph(guide.maintenance))}
  ${block('Na záver', paragraph(guide.conclusion))}
  ${block('Zdroje', sources)}
  ${article ? `<p class="diy-note">${esc(formatArticleDate(article.date))} · tím Novinko</p>
  <p class="article-editorial"><a href="/impressum.html">O redakcii a používaní AI</a><a href="/pravo-na-opravu.html">Upozorniť na chybu</a></p>` : ''}
  ${share}
  ${dalsie.length ? block('Ďalšie z rubriky Dom a záhrada', `<ul>${dalsie.map(d => `<li><a href="${esc(d.url)}">${esc(d.title)}</a></li>`).join('')}</ul>`) : ''}
</div>`;

  const title = `${guide.seoTitle || guide.title} — Novinko`;
  const description = guide.metaDescription || guide.intro;
  const page = renderPage(article
    ? { title, description, telo, theme: 'zahrada', canonical: url, image: article.imageUrl, date: article.date,
      jsonLd: howTo(guide, article, url) }
    // Drafts and previews must never be indexed.
    : { title, description, telo, theme: 'zahrada', noindex: true });
  return page.replace('</head>', '  <link rel="stylesheet" href="/assets/diy/diy.css" />\n</head>');
}

function howTo(guide, article, url) {
  return JSON.stringify({ '@context': 'https://schema.org', '@type': 'HowTo', name: guide.title,
    description: guide.metaDescription || guide.intro, image: article.imageUrl || undefined,
    datePublished: article.date, mainEntityOfPage: url,
    tool: list(guide.tools).map(name => ({ '@type': 'HowToTool', name })),
    supply: list(guide.materials).map(item => ({ '@type': 'HowToSupply', name: item.name })),
    step: guide.steps.map((step, i) => ({ '@type': 'HowToStep', position: i + 1, name: step.title, text: step.text })),
  }).replace(/</g, '\\u003c');
}

// Plain text of the guide for the Sheet's body column (archive, search, legacy page).
function guideText(guide) {
  return [guide.intro, ...guide.steps.map((step, i) => `${i + 1}. ${step.title}. ${step.text}`),
    ...list(guide.safety), guide.maintenance, guide.conclusion].filter(Boolean).join('\n\n');
}

module.exports = { validateGuide, renderGuide, totalCost, guideText };
