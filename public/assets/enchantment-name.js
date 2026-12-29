(function () {
  'use strict';
  const families = new Set(['Avatar', 'Aphelion', 'Paradigm', 'Impetus']);
  const escape = text => String(text).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);

  // Incompatibility lists also contain plain names and rules such as "Other Avatars".
  window.SSSEnchantmentName = function (entry, label) {
    const name = typeof entry === 'string' ? entry : entry.name;
    const family = typeof entry === 'string'
      ? name.match(/^(?:Other )?(Avatar|Aphelion|Paradigm|Impetus)(?:s|es)?\b/)?.[1]
      : entry.category;
    const tone = families.has(family) ? family.toLowerCase() : 'default';
    return `<span class="enchantment-name enchantment-${tone}">${escape(label ?? name)}</span>`;
  };
})();
