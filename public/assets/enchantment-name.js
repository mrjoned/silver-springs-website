(function () {
  'use strict';
  const families = new Set(['Avatar', 'Aphelion', 'Paradigm', 'Impetus']);
  const sources = new Map([
    ['Vanilla', 'vanilla'],
    ['Enhanced Vanilla', 'enhanced'],
    ['Curse', 'curse'],
  ]);
  // Incompatibility lists omit the catalog's star, and two use a legacy spelling.
  const mythicals = new Map([
    ['Cryovolcano', 'cryovolcano'],
    ['Cyclotron', 'cyclotron'],
    ['Man-Eater', 'man-eater'],
    ['Ragnarok', 'ragnarok'],
    ['Tartarean Hellhound', 'hellhound'],
    ['Tartean Hellhound', 'hellhound'],
    ['Tesseract', 'tesseract'],
    ['Whirlpool', 'whirlpool'],
    ['Whispering', 'whispering'],
  ]);
  const escape = text => String(text).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);

  // Incompatibility lists also contain plain names and rules such as "Other Avatars".
  function renderName(entry, label) {
    const name = typeof entry === 'string' ? entry : entry.name;
    const palette = mythicals.get(name.replace(/\s*🌟\uFE0F?$/u, ''));
    if (palette || entry.source === 'Mythical') {
      // Keep the emoji outside the clipped lettering so its native gold stays visible.
      const text = String(label ?? name);
      const star = text.indexOf('🌟');
      const title = star < 0 ? text : text.slice(0, star);
      const suffix = star < 0 ? '' : text.slice(star);
      return `<span class="enchantment-name enchantment-mythical" data-mythical="${palette || 'default'}"><span class="mythical-title">${escape(title)}</span>${escape(suffix)}</span>`;
    }
    const family = typeof entry === 'string'
      ? name.match(/^(?:Other )?(Avatar|Aphelion|Paradigm|Impetus)(?:s|es)?\b/)?.[1]
      : entry.category;
    const tone = families.has(family) ? family.toLowerCase() : sources.get(entry.source) ?? 'default';
    return `<span class="enchantment-name enchantment-${tone}">${escape(label ?? name)}</span>`;
  }

  // Conflict lists store names, not catalog entries. Reindex when a tool refreshes its data.
  const indexes = new WeakMap();
  const vanillaBases = new Set(['blast protection', 'fire protection', 'projectile protection', 'fire aspect']);
  renderName.reference = (name, entries) => {
    if (!indexes.has(entries)) {
      indexes.set(entries, new Map(entries.map(entry => [entry.name.toLowerCase(), entry])));
    }
    const key = name.trim().toLowerCase().replace(/ \(including [^)]+\)$/, '');
    const entry = indexes.get(entries).get(key);
    if (entry) return renderName(entry, name);
    // These base names only appear in the catalog as Runecrafted upgrades.
    if (vanillaBases.has(key)) return renderName({ name, source: 'Vanilla' });
    return renderName(name);
  };
  window.SSSEnchantmentName = renderName;
})();
