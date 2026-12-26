(function () {
  'use strict';

  const key = 'sss-enchantment-tracker-v1';
  const gems = [
    { name: 'Agility', effect: '+5% movement speed' },
    { name: 'Haste', effect: '+5% attack speed' },
    { name: 'Tenacity', effect: '+10% knockback resistance; +5% stun resistance' },
    { name: 'Vigor', effect: '+1 Max Health (½ heart)' },
    { name: 'Favor', effect: '+0.25 Luck' },
    { name: 'Preservation', effect: '+1 armor' },
    { name: 'Fortitude', effect: '+2 armor toughness' },
  ];
  const gemNames = new Set(gems.map(gem => gem.name));
  const boundedInt = (value, max) => Math.max(1, Math.min(max, Math.floor(Number(value) || 1)));
  const quantity = value => boundedInt(value, 999);
  const maxLevel = enchantment => (
    enchantment.costRule === 'once' || enchantment.source === 'Mythical' ? 1 : boundedInt(enchantment.maxLevel, 10)
  );
  const level = (enchantment, value) => boundedInt(value, maxLevel(enchantment));
  const rowKey = row => row.id + ':' + row.level;

  function read(catalog) {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(key)); } catch (_) {}
    const enchantments = new Map();
    const trackedGems = new Map();
    for (const row of Array.isArray(saved?.enchantments) ? saved.enchantments : []) {
      const entry = catalog.get(row?.id);
      if (!entry) continue;
      const clean = { id: entry.id, level: level(entry, row.level), quantity: quantity(row.quantity), acquired: row.acquired === true };
      enchantments.set(rowKey(clean), clean);
    }
    for (const row of Array.isArray(saved?.gems) ? saved.gems : []) {
      if (gemNames.has(row?.name)) trackedGems.set(row.name, {
        name: row.name, quantity: quantity(row.quantity), acquired: row.acquired === true,
      });
    }
    return { enchantments: [...enchantments.values()], gems: [...trackedGems.values()] };
  }

  function save(state) {
    try {
      localStorage.setItem(key, JSON.stringify(state));
      return true;
    } catch (_) { return false; }
  }

  // An imported piece owns one copy. Editing the tracker itself moves the whole row.
  function moveLevel(rows, row, next, copies = row.quantity) {
    if (next === row.level) return row;
    const target = rows.find(other => other.id === row.id && other.level === next);
    if (target && target.quantity + copies > 999) return null;
    const acquired = row.acquired && next < row.level;
    const index = rows.indexOf(row);
    if (target) {
      target.quantity += copies;
      target.acquired = target.acquired && acquired;
    } else if (copies === row.quantity) {
      Object.assign(row, { level: next, acquired });
      return row;
    }
    row.quantity -= copies;
    if (!row.quantity) rows.splice(index, 1);
    if (target) return target;
    const split = { id: row.id, level: next, quantity: copies, acquired };
    rows.splice(index + 1, 0, split);
    return split;
  }

  // Remember only the extra gems supplied by this build. Existing wishlist gems
  // cover sockets first and survive when a socket is emptied or swapped.
  function syncGems(rows, counts, link) {
    let changed = false;
    for (const { name } of gems) {
      const planned = counts[name] || 0;
      if ((link.previous[name] || 0) === planned) continue;
      const row = rows.find(gem => gem.name === name);
      const current = row?.quantity || 0;
      const manual = Math.max(0, current - (link.added[name] || 0));
      const next = Math.max(manual, Math.min(999, planned));
      link.added[name] = next - manual;
      link.previous[name] = planned;
      if (current === next) continue;
      changed = true;
      if (!row) rows.push({ name, quantity: next, acquired: false });
      else if (!next) rows.splice(rows.indexOf(row), 1);
      else {
        if (next > current) row.acquired = false;
        row.quantity = next;
      }
    }
    return changed;
  }

  function syncBuild(state, catalog, link, counts, edit) {
    let updated = syncGems(state.gems, counts, link);
    if (edit) {
      const entry = catalog.get(edit.id);
      const row = state.enchantments.find(row => row.id === edit.id && row.level === edit.from);
      if (entry && row && row.level !== edit.to) {
        if (!moveLevel(state.enchantments, row, level(entry, edit.to), 1)) {
          return { updated, error: 'Tracker limit reached. You can track up to 999 copies per level.' };
        }
        updated = true;
      }
    }
    return { updated };
  }

  // Allocate higher levels first so a single equipped copy never satisfies two rows.
  function plannedCopies(rows, equipped) {
    const remaining = new Map();
    for (const entry of equipped) {
      if (!remaining.has(entry.name)) remaining.set(entry.name, []);
      remaining.get(entry.name).push(entry.level);
    }
    for (const levels of remaining.values()) levels.sort((a, b) => a - b);
    const result = new Map();
    for (const row of [...rows].sort((a, b) => b.level - a.level)) {
      const levels = remaining.get(row.enchantment.name) || [];
      const first = levels.findIndex(value => value >= row.level);
      result.set(rowKey(row), first < 0 ? 0 : levels.splice(first, row.quantity).length);
    }
    return result;
  }

  function addRunes(totals, enchantment, targetLevel, copies = 1) {
    if (enchantment.costMode === 'free') return;
    const count = level(enchantment, targetLevel) * quantity(copies);
    for (const rune of enchantment.runes || []) totals.set(rune, (totals.get(rune) || 0) + count);
  }

  function totals(state, catalog) {
    const runes = new Map();
    for (const row of state.enchantments) {
      const enchantment = catalog.get(row.id);
      if (enchantment) addRunes(runes, enchantment, row.level, row.quantity);
    }
    return {
      runes: [...runes].sort(([a], [b]) => a.localeCompare(b)),
      gems: gems.flatMap(gem => {
        const row = state.gems.find(row => row.name === gem.name);
        return row ? [[gem.name, row.quantity]] : [];
      }),
    };
  }

  globalThis.SSSToolRequirements = { key, gems, quantity, maxLevel, level, read, save, addRunes, totals,
    rowKey, moveLevel, syncBuild, plannedCopies };
})();
