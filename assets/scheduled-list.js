// publikovat.html: list of scheduled articles, preview and cancelling.
(() => {
  const el = (id) => document.getElementById(id);
  const form = el('f'), box = el('scheduledList'), button = el('scheduledBtn');
  const when = (iso) => new Date(iso).toLocaleString('sk-SK', { dateStyle: 'medium', timeStyle: 'short' });
  const node = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const categoryValue = (item) => (item.meta?.cryptoBrief ? 'krypto-kratko' : item.category);
  const categoryName = (item) => [...form.elements.category.options]
    .find((o) => o.value === categoryValue(item))?.textContent || item.category;

  async function call(payload) {
    const password = form.elements.password.value;
    if (!password) throw new Error('Najprv vyplň heslo vo formulári.');
    const res = await fetch('/.netlify/functions/manual-publish', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Požiadavka zlyhala.');
    return data;
  }

  // Puts a cancelled article back into the form, so nothing gets lost.
  function restore(item) {
    form.reset();
    const set = (name, value) => { if (form.elements[name]) form.elements[name].value = value || ''; };
    set('password', lastPassword);
    for (const key of ['headline', 'perex', 'text', 'imageUrl', 'imageCredit', 'source', 'sourceUrl']) set(key, item[key]);
    set('category', categoryValue(item));
    const date = new Date(item.publishAt);
    set('publishAt', new Date(date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
    if (item.category === 'zahady') {
      const meta = item.meta || {};
      for (const key of ['subcategory', 'contentType', 'series', 'canonicalTopic', 'newAngleReason', 'country', 'location', 'historicalPeriod', 'imageKind', 'seoTitle', 'metaDescription', 'focusKeyword']) set(key, meta[key]);
      set('topicAliases', (meta.aliases || []).join(', '));
      for (const key of ['persons', 'mainEntities', 'secondaryKeywords', 'tags']) set(key, (meta[key] || []).join(', '));
      NovinkoSources.fill(form, meta.sources);
    }
    if (item.category === 'recepty') {
      const lines = item.text.split('\n\n');
      const from = lines.indexOf('Suroviny:'), to = lines.indexOf('Postup:');
      const meta = lines[2] || '';
      set('receptIntro', lines[0]);
      set('receptKategoria', (lines[1] || '').replace('Kategória: ', ''));
      set('receptPrep', meta.match(/Príprava: (\d+)/)?.[1]);
      set('receptCook', meta.match(/Varenie: (\d+)/)?.[1]);
      set('receptServings', meta.match(/Porcie: (\d+)/)?.[1]);
      if (from > 0 && to > from) {
        set('receptSuroviny', lines.slice(from + 1, to).join('\n'));
        set('receptPostup', lines.slice(to + 1).map((l) => l.replace(/^\d+\.\s*/, '')).join('\n'));
      }
    }
    toggleReceptFields();
  }

  let lastPassword = '';

  function render(items) {
    box.replaceChildren();
    if (!items.length) { box.append(node('p', 'Žiadne naplánované články.')); return; }
    box.append(node('h2', `Naplánované články (${items.length})`));
    for (const item of items) {
      const entry = node('article', '', 'scheduled-item');
      entry.append(node('small', `${when(item.publishAt)} · ${categoryName(item)}`), node('h3', item.headline));
      if (item.imageUrl) {
        const img = node('img');
        img.src = item.imageUrl; img.alt = ''; img.loading = 'lazy';
        entry.append(img);
      }
      const details = node('details');
      const body = node('div');
      body.innerHTML = NovinkoLinks.renderBlocks(item.text, item.category === 'zahady');
      details.append(node('summary', 'Perex a celý text'), node('p', item.perex, 'scheduled-perex'), body);
      const cancel = node('button', 'Zrušiť', 'secondary');
      cancel.type = 'button';
      cancel.addEventListener('click', async () => {
        const draft = form.elements.headline.value.trim() || form.elements.text.value.trim();
        if (!confirm(`Zrušiť „${item.headline}“?\n\nČlánok sa nezverejní a vráti sa do formulára.`
          + (draft ? '\n\nPOZOR: to, čo máš teraz vo formulári rozpísané, sa prepíše.' : ''))) return;
        cancel.disabled = true;
        const status = el('status');
        try {
          lastPassword = form.elements.password.value;
          const data = await call({ action: 'cancel', id: item.id });
          restore(data.item);
          entry.remove();
          status.className = 'ok';
          status.textContent = 'Zrušené. Článok je späť vo formulári. Ak ho chceš zverejniť, ulož ho skôr, než stránku zavrieš.';
          form.scrollIntoView({ behavior: 'smooth' });
        } catch (e) {
          cancel.disabled = false;
          status.className = 'err'; status.textContent = e.message;
          status.scrollIntoView({ behavior: 'smooth' });
        }
      });
      entry.append(details, cancel);
      box.append(entry);
    }
  }

  button.addEventListener('click', async () => {
    button.disabled = true;
    box.replaceChildren(node('p', 'Načítavam…'));
    try { render((await call({ action: 'scheduled' })).items); }
    catch (e) { box.replaceChildren(node('p', e.message, 'scheduled-error')); }
    finally { button.disabled = false; }
  });
})();
