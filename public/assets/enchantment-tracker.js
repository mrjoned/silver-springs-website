(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const catalogElement = $('tracker-catalog');
  if (!catalogElement) return;

  const api = window.SSSToolRequirements;
  const catalog = new Map(JSON.parse(catalogElement.textContent).map(entry => [entry.id, entry]));
  const searchEntries = [...catalog.values()].map(entry => ({
    entry,
    name: entry.name.toLowerCase(),
    text: entry.description.replace(/<[^>]+>/g, ' ').toLowerCase(),
  }));
  const sourceDocuments = new Map();
  const escape = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const roman = n => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n];
  const panel = $('tracker-panel');
  const search = $('tracker-search');
  const list = $('tracker-list');
  const buildItems = $('tracker-build-items');
  let state = api.read(catalog);
  let build = { recipes: [], gems: {} };
  let extras = [];

  const isTracked = id => state.enchantments.some(row => row.id === id);
  const status = message => { $('tracker-status').textContent = message; };

  function show() {
    panel.open = true;
    requestAnimationFrame(() => $('enchantment-tracker').scrollIntoView({ block: 'nearest' }));
  }

  function syncTrackButtons(doc) {
    doc.querySelectorAll('[data-track-enchantment]').forEach(button => {
      const entry = catalog.get(button.dataset.trackEnchantment);
      if (!entry) return;
      const tracked = isTracked(entry.id);
      const text = tracked ? 'Tracked' : '+ Track';
      if (button.textContent !== text) button.textContent = text;
      button.setAttribute('aria-label', tracked ? entry.name + ' is tracked. View tracker' : 'Track ' + entry.name);
    });
  }

  function renderMatches() {
    const query = search.value.trim().toLowerCase();
    if (!query) {
      $('tracker-matches').replaceChildren();
      return;
    }
    const matching = searchEntries.filter(row => row.name.includes(query) || row.text.includes(query));
    matching.sort((a, b) => Number(b.name.includes(query)) - Number(a.name.includes(query)));
    $('tracker-matches').innerHTML = matching.slice(0, 8).map(({ entry }) => {
      const tracked = isTracked(entry.id);
      return `<div class="tracker-match">${window.SSSEnchantmentName(entry)}<button type="button" data-track-enchantment="${escape(entry.id)}" aria-label="Track ${escape(entry.name)}"${tracked ? ' disabled' : ''}>${tracked ? 'Tracked' : '+ Track'}</button></div>`;
    }).join('') + (matching.length > 8 ? `<p>Showing 8 of ${matching.length} matches. Refine your search to see more.</p>` : '');
    if (!matching.length) $('tracker-matches').innerHTML = '<p>No matching enchantments.</p>';
  }

  function itemMarkup(row, kind) {
    const entry = kind === 'enchantment' ? catalog.get(row.id) : null;
    const name = entry?.name ?? row.name;
    const key = entry ? api.rowKey(row) : row.name;
    const max = entry ? api.maxLevel(entry) : 1;
    const levels = max > 1 ? `<label>Level<select data-field="level" aria-label="Level for ${escape(name)}">${Array.from({ length: max }, (_, i) =>
      `<option value="${i + 1}"${i + 1 === row.level ? ' selected' : ''}>${roman(i + 1)}</option>`
    ).join('')}</select></label>` : '';
    const recipe = entry && entry.costMode !== 'free' && entry.runes.length
      ? `<details class="tracker-recipe"><summary>${entry.costRule === 'once' ? 'One-time rune recipe' : 'Rune recipe per level'}</summary><p>${entry.runes.map(escape).join(' · ')}</p></details>`
      : '';
    return `<article class="tracker-entry" data-kind="${kind}" data-key="${escape(key)}" data-acquired="${row.acquired}">
      <div class="tracker-entry-title">
        <label><input type="checkbox" data-field="acquired" aria-label="Mark ${escape(name)} acquired"${row.acquired ? ' checked' : ''}><strong>${entry ? window.SSSEnchantmentName(entry) : escape(name)}</strong></label>
        <button type="button" data-remove aria-label="Remove ${escape(name)}">×</button>
      </div>
      <div class="tracker-fields">${levels}<label>Quantity<input type="number" data-field="quantity" min="1" max="999" step="1" value="${row.quantity}" aria-label="Quantity for ${escape(name)}"></label></div>
      ${recipe}
    </article>`;
  }

  function totalsMarkup(title, rows) {
    const count = rows.reduce((sum, [, amount]) => sum + amount, 0);
    return `<h3>${title} (${count.toLocaleString()})</h3>` + (rows.length
      ? '<dl>' + rows.map(([name, amount]) => `<div><dt>${escape(name)}</dt><dd>${amount.toLocaleString()}</dd></div>`).join('') + '</dl>'
      : '<p>None needed.</p>');
  }

  function buildLabel(row) {
    if (!row.id) return row.name + ' gem';
    const level = api.maxLevel(catalog.get(row.id)) > 1 ? ' ' + roman(row.level) : '';
    const upgrade = row.covered ? ' ' + roman(row.covered) + ' →' : '';
    return row.name + upgrade + level + (row.donor ? ' (Envy)' : '');
  }

  function render() {
    const previous = new Map(extras.map(row => [row.key, row]));
    extras = api.buildExtras(state, catalog, build);
    for (const row of extras) {
      const old = previous.get(row.key);
      row.acquired = Boolean(old?.acquired && old.quantity >= row.quantity);
    }
    const hasItems = state.enchantments.length || state.gems.length || extras.length;
    list.innerHTML = hasItems ? state.enchantments.map(row => itemMarkup(row, 'enchantment')).join('') +
      state.gems.map(row => itemMarkup(row, 'gem')).join('') :
      '<p>Track an enchantment from this search, the Lexicon, or the Equipment Guide. Add gems by type.</p>';
    $('tracker-build').hidden = !extras.length;
    buildItems.innerHTML = extras.map((row, index) =>
      `<label><input type="checkbox" data-extra="${index}"${row.acquired ? ' checked' : ''}><span>${row.id ? window.SSSEnchantmentName(catalog.get(row.id), buildLabel(row)) : escape(buildLabel(row))}</span><strong>×${row.quantity}</strong></label>`
    ).join('');
    renderTotals();
    $('tracker-copy').disabled = !hasItems;
    $('tracker-clear').disabled = !state.enchantments.length && !state.gems.length;
    renderMatches();
    for (const { doc } of sourceDocuments.values()) syncTrackButtons(doc);
  }

  function renderTotals() {
    const rows = [...state.enchantments, ...state.gems, ...extras];
    const acquired = rows.filter(row => row.acquired).length;
    $('tracker-count').textContent = acquired ? `${acquired}/${rows.length} acquired` : `${rows.length} tracked`;
    const { runes, gems } = api.totals(state, catalog, extras);
    $('tracker-totals').innerHTML = totalsMarkup('Runes', runes) + totalsMarkup('Gems', gems) +
      (acquired ? '<p>Totals include checked-off items.</p>' : '');
  }

  buildItems.addEventListener('change', event => {
    extras[event.target.dataset.extra].acquired = event.target.checked;
    renderTotals();
  });

  function changed(message, info) {
    const saved = api.save(state);
    render();
    if (info) [...list.children].find(el => el.dataset.kind === info.kind && el.dataset.key === info.key)
      ?.querySelector('[data-field="' + info.field + '"]')?.focus({ preventScroll: true });
    status(saved ? message : message + ' Your browser could not save this list for later.');
    document.dispatchEvent(new Event('sss:tracker-change'));
  }

  function addEnchantment(id) {
    const entry = catalog.get(id);
    if (!entry) return;
    if (isTracked(id)) {
      show();
      return;
    }
    state.enchantments.push({ id, level: 1, quantity: 1, acquired: false });
    panel.open = true;
    changed('Tracking ' + entry.name + '.');
  }

  function connectSource(frame, doc) {
    const existing = sourceDocuments.get(frame);
    existing?.observer.disconnect();
    existing?.controller.abort();
    sourceDocuments.delete(frame);
    const cards = doc.querySelector('#cards');
    if (!cards) return;
    const controller = new AbortController();
    const observer = new MutationObserver(() => syncTrackButtons(doc));
    observer.observe(cards, { childList: true, subtree: true });
    doc.addEventListener('click', event => {
      const button = event.target.closest('[data-track-enchantment]');
      if (button) addEnchantment(button.dataset.trackEnchantment);
    }, { signal: controller.signal });
    sourceDocuments.set(frame, { doc, observer, controller });
    syncTrackButtons(doc);
  }

  function rowInfo(control) {
    const { kind, key } = control.closest('.tracker-entry').dataset;
    const rows = kind === 'enchantment' ? state.enchantments : state.gems;
    const index = rows.findIndex(row => (kind === 'enchantment' ? api.rowKey(row) : row.name) === key);
    return { kind, key, rows, index, row: rows[index] };
  }

  search.addEventListener('input', renderMatches);
  $('tracker-matches').addEventListener('click', event => {
    const button = event.target.closest('[data-track-enchantment]');
    if (!button) return;
    addEnchantment(button.dataset.trackEnchantment);
    search.focus({ preventScroll: true });
  });

  const gemSelect = $('tracker-gem');
  api.gems.forEach(gem => gemSelect.add(new Option(gem.name, gem.name)));
  $('tracker-add-gem').addEventListener('submit', event => {
    event.preventDefault();
    const name = gemSelect.value;
    if (!api.gems.some(gem => gem.name === name)) return;
    const row = state.gems.find(gem => gem.name === name);
    if (row) {
      if (row.quantity === 999) { status('The quantity limit is 999 per gem.'); return; }
      row.quantity++;
      row.acquired = false;
    } else state.gems.push({ name, quantity: 1, acquired: false });
    changed('Added one ' + name + ' gem.');
  });

  list.addEventListener('change', event => {
    const { field } = event.target.dataset;
    if (!field) return;
    const info = rowInfo(event.target);
    const { row } = info;
    if (!row) return;
    if (field === 'acquired') row.acquired = event.target.checked;
    if (field === 'quantity') {
      const value = api.quantity(event.target.value);
      if (value > row.quantity) row.acquired = false;
      row.quantity = value;
    }
    if (field === 'level') {
      const next = api.level(catalog.get(row.id), event.target.value);
      const moved = api.moveLevel(info.rows, row, next);
      if (!moved) {
        event.target.value = row.level;
        status('You can track up to 999 copies per level.');
        return;
      }
      info.key = api.rowKey(moved);
    }
    changed('Tracker updated.', { ...info, field });
  });
  list.addEventListener('click', event => {
    const button = event.target.closest('[data-remove]');
    if (!button) return;
    const { rows, index } = rowInfo(button);
    if (index === -1) return;
    rows.splice(index, 1);
    changed('Removed from the tracker.');
    search.focus({ preventScroll: true });
  });

  $('tracker-copy').addEventListener('click', async () => {
    const { runes, gems } = api.totals(state, catalog, extras);
    const names = state.enchantments.map(row => {
      const entry = catalog.get(row.id);
      const selectedLevel = api.maxLevel(entry) > 1 ? ' ' + roman(row.level) : '';
      return `[${row.acquired ? 'x' : ' '}] ${entry.name}${selectedLevel} ×${row.quantity}`;
    });
    for (const row of extras.filter(row => row.id)) {
      names.push(`[${row.acquired ? 'x' : ' '}] ${buildLabel(row)} ×${row.quantity}`);
    }
    const lines = rows => rows.length ? rows.map(([name, quantity]) => name + ': ' + quantity) : ['None'];
    const text = ['Enchantment tracker', '', 'Enchantments', ...(names.length ? names : ['None']),
      '', 'Total runes', ...lines(runes), '', 'Gems', ...(gems.length ? gems.map(([name, count]) => {
        const acquired = [...state.gems, ...extras].filter(row => !row.id && row.name === name).every(row => row.acquired);
        return `[${acquired ? 'x' : ' '}] ${name}: ${count}`;
      }) : ['None'])].join('\n');
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch (_) {
      const field = document.createElement('textarea');
      field.value = text;
      document.body.append(field);
      field.select();
      try { copied = document.execCommand('copy'); } catch (_) {}
      field.remove();
      $('tracker-copy').focus({ preventScroll: true });
    }
    status(copied ? 'List copied.' : 'Copy is unavailable in this browser.');
  });
  $('tracker-clear').addEventListener('click', () => {
    if (!confirm('Clear your wishlist? Items required by your current build will still appear.')) return;
    state = { enchantments: [], gems: [] };
    changed('Wishlist cleared.');
    search.focus({ preventScroll: true });
  });

  window.addEventListener('storage', event => {
    if (event.key !== api.key && event.key !== null) return;
    state = api.read(catalog);
    render();
    document.dispatchEvent(new Event('sss:tracker-change'));
  });

  function syncBuild(link, counts, edit) {
    const result = api.syncBuild(state, catalog, link, counts, edit);
    if (result.updated) changed('Updated from Build Planner.');
    if (result.error) status(result.error);
    return result;
  }

  function setBuild(recipes, gems) {
    const next = { recipes: recipes.filter(row => catalog.has(row.id)), gems };
    if (JSON.stringify(next) === JSON.stringify(build)) return;
    build = next;
    render();
  }

  window.SSSTracker = { connectSource, show, syncBuild, setBuild, enchantments: () => state.enchantments.map(row => ({ ...row })) };
  render();
})();
