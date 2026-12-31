// publikovat.html: fills the form from an article written in an AI chat.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.attach();
})(this, function () {
  'use strict';

  const INSTRUCTION = `Si redaktor slovenského spravodajského portálu Novinko.sk. Keď ťa požiadam o článok, najprv si vyhľadaj aktuálne informácie na webe.

Pravidlá:
- Profesionálna slovenčina, žiadny clickbait ani zavádzajúci titulok.
- Nevymýšľaj fakty, citácie ani zdroje. Čo sa nedá overiť, vynechaj alebo to napíš do poznámok.
- Oddeľuj potvrdené fakty od odhadov a scenárov.
- V texte článku nepoužívaj odkazy, hviezdičky ani iné formátovanie. Odseky oddeľuj prázdnym riadkom.
- Pri kryptomenách pridaj na koniec upozornenie na riziko a neodporúčaj kupovať ani predávať.

Odpovedz IBA v tomto tvare, v jednom bloku kódu, aby sa dal skopírovať naraz:

TITULOK: (najviac 90 znakov, v jednom riadku)
PEREX: (1 až 2 vety)
RUBRIKA: (jedna z: AI, Krypto, Krátko z krypta, Krypto škola, Slovensko, Svet, Ekonomika, Šport, Dom a záhrada)
ZDROJ: (názov hlavného zdroja)
ODKAZ: (presná adresa hlavného zdroja)
TEXT:
(celý článok)
POZNÁMKY:
(všetky zdroje s odkazmi, čo treba overiť, prompt na obrázok, popis na Facebook)`;

  const KEYS = { TITULOK: 'headline', PEREX: 'perex', RUBRIKA: 'category', ZDROJ: 'source', ODKAZ: 'sourceUrl', TEXT: 'text', POZNAMKY: 'notes' };
  const CATEGORIES = { 'ai': 'ai', 'krypto': 'krypto', 'kratko z krypta': 'krypto-kratko', 'krypto skola': 'krypto-skola',
    'slovensko': 'slovensko', 'svet': 'svet', 'ekonomika': 'ekonomika', 'sport': 'sport', 'zahrada': 'zahrada', 'dom a zahrada': 'zahrada' };
  const plain = (value) => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // Chat apps leave citation marks and Markdown behind; none of it belongs on the page.
  function clean(value) {
    return value
      .replace(/\uE200[\s\S]*?\uE201/g, '').replace(/[\uE000-\uF8FF]/g, '')
      .replace(/【[^】]*】/g, '').replace(/:contentReference\[[^\]]*\](\{[^}]*\})?/g, '')
      .replace(/[ \t]*\(\[[^\]]*\]\(https?:[^)\s]*\)\)/g, '')
      .replace(/\[([^\]]*)\]\(https?:[^)\s]*\)/g, '$1')
      .replace(/\*\*|__/g, '').replace(/^#{1,6}[ \t]+/gm, '')
      .replace(/\n{3,}/g, '\n\n').trim();
  }

  function parse(input) {
    const parts = {};
    let current = null;
    for (const line of String(input || '').replace(/\r\n?/g, '\n').split('\n')) {
      if (/^\s*```/.test(line)) continue;
      const match = line.match(/^[\s#*>]*([\p{L}]+)\s*:\**\s*(.*)$/u);
      const key = match && match[1] === match[1].toUpperCase() ? KEYS[plain(match[1])] : null;
      // Inside the notes nothing starts a new part: they may repeat these words.
      if (key && current !== 'notes' && !(key in parts)) { current = key; parts[key] = [match[2]]; }
      else if (current) parts[current].push(line);
    }
    const get = (key) => (parts[key] || []).join('\n').trim();
    const article = {
      headline: clean(get('headline')).replace(/\s+/g, ' '),
      perex: clean(get('perex')).replace(/\s+/g, ' '),
      text: clean(get('text')),
      category: CATEGORIES[plain(clean(get('category'))).toLowerCase().replace(/[.\s]+$/, '')] || '',
      source: clean(get('source')),
      sourceUrl: get('sourceUrl').match(/https?:\/\/[^\s<>()\[\]"']+/)?.[0].replace(/[.,;]+$/, '') || '',
      notes: get('notes'),
    };
    if (!article.headline || !article.text) throw new Error('Nenašiel som TITULOK a TEXT. Skopíruj celú odpoveď od AI, napísanú podľa pokynu.');
    return article;
  }

  function attach() {
    const el = (id) => document.getElementById(id);
    const form = el('f'), dialog = el('aiDialog'), input = el('aiInput'), message = el('aiMessage');
    el('aiBtn').addEventListener('click', () => { input.value = ''; message.textContent = ''; dialog.showModal(); });
    el('aiCancel').addEventListener('click', () => dialog.close());
    el('aiInstruction').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(INSTRUCTION);
        message.textContent = 'Pokyn je skopírovaný. Vlož ho v ChatGPT do pokynov projektu.';
      } catch {
        input.value = INSTRUCTION; input.select();
        message.textContent = 'Kopírovanie nevyšlo. Skopíruj označený text ručne.';
      }
    });
    el('aiFill').addEventListener('click', () => {
      let article;
      try { article = parse(input.value); }
      catch (e) { message.textContent = e.message; return; }
      if ((form.elements.headline.value.trim() || form.elements.text.value.trim())
        && !confirm('Vo formulári už niečo je. Prepísať?')) return;
      // A recipe or mystery article needs its own fields, which this format does not carry.
      form.elements.category.value = article.category || 'ai';
      for (const key of ['headline', 'perex', 'text', 'source', 'sourceUrl']) form.elements[key].value = article[key];
      toggleReceptFields();
      el('aiNotes').textContent = article.notes;
      el('aiNotesBox').hidden = !article.notes;
      const status = el('status');
      status.className = article.category ? 'ok' : 'err';
      status.textContent = article.category ? 'Vyplnené. Článok si prečítaj, pridaj obrázok a skontroluj cez Náhľad.'
        : 'Vyplnené, ale rubriku som nerozpoznal. Vyber ju ručne.';
      dialog.close();
    });
    form.addEventListener('reset', () => { el('aiNotesBox').hidden = true; });
  }

  return { parse, clean, attach, INSTRUCTION };
});
