import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const saved = new Map();
const sandbox = {
  localStorage: {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  },
};
runInNewContext(readFileSync('public/assets/tool-requirements.js', 'utf8'), sandbox);
const api = sandbox.SSSToolRequirements;
const names = {};
runInNewContext(readFileSync('public/assets/enchantment-name.js', 'utf8'), { window: names });
const label = names.SSSEnchantmentName;
const sourceExamples = [
  { name: 'Mending', source: 'Vanilla', tone: 'vanilla' },
  { name: 'Bane of Arthropods', source: 'Enhanced Vanilla', tone: 'enhanced' },
  { name: 'Curse of Binding', source: 'Curse', tone: 'curse' },
  { name: 'Kindle Touch', source: 'Runecrafted', tone: 'default' },
  { name: 'Fire Aspect III', source: 'Runecrafted', tone: 'default' },
  { name: 'Avatar of Bats', source: 'Runecrafted', category: 'Avatar', tone: 'avatar' },
];
for (const entry of sourceExamples) {
  assert.ok(label(entry).includes('enchantment-' + entry.tone + '"'));
  assert.equal(label.reference(entry.name, sourceExamples), label(entry));
}
assert.match(label.reference('Bane Of Arthropods', sourceExamples), /enchantment-enhanced"/);
assert.match(label.reference('Fire Aspect (including III)', sourceExamples), /enchantment-vanilla"/);
assert.match(label.reference('Mending', [{ name: 'Mending', source: 'Enhanced Vanilla' }]), /enchantment-enhanced"/);
assert.match(label.reference('Other Paradigms', sourceExamples), /enchantment-paradigm"/);
assert.match(label.reference('Cryovolcano', sourceExamples), /data-mythical="cryovolcano"/);
assert.match(label.reference('<b>Unknown</b>', sourceExamples), /&lt;b&gt;Unknown&lt;\/b&gt;/);
for (const [category, name, tone] of [
  ['Avatar', 'Avatar of Bats', 'avatar'],
  ['Aphelion', 'Aphelion of Ceres', 'aphelion'],
  ['Paradigm', 'Paradigm of Greed', 'paradigm'],
  ['Paradigm', 'Paradigm of Envy', 'paradigm'],
  ['Impetus', 'Impetus of Athena', 'impetus'],
  ['Utility', 'Mending', 'default'],
]) {
  const markup = label({ name, category });
  assert.equal(markup, label(name));
  assert.ok(markup.includes('enchantment-' + tone + '"'));
}
assert.match(label('Other Impetuses'), /enchantment-impetus"/);
assert.match(label('Other Avatars'), /enchantment-avatar"/);
const theme = readFileSync('public/assets/tool-theme.css', 'utf8');
const palettes = new Set();
for (const name of ['Cryovolcano', 'Cyclotron', 'Man-Eater', 'Ragnarok', 'Tartarean Hellhound', 'Tesseract', 'Whirlpool', 'Whispering']) {
  const markup = label({ name: name + '🌟', source: 'Mythical' });
  const palette = markup.match(/data-mythical="([^"]+)"/)[1];
  assert.notEqual(palette, 'default');
  assert.ok(theme.includes(`[data-mythical="${palette}"]`));
  assert.ok(markup.includes(`>${name}</span>🌟</span>`));
  assert.equal(label(name), markup.replace('🌟', ''));
  palettes.add(palette);
}
assert.equal(palettes.size, 8);
assert.match(label('Tartean Hellhound'), /data-mythical="hellhound"/);
assert.match(label({ name: 'New <relic>🌟', source: 'Mythical' }, 'New <relic>🌟 & more'), /New &lt;relic&gt;<\/span>🌟 &amp; more/);
assert.equal(label({ name: '<a>', category: '" onclick="bad' }), '<span class="enchantment-name enchantment-default">&lt;a&gt;</span>');
assert.match(label('Paradigm of Greed', 'Greed & <Envy>'), /Greed &amp; &lt;Envy&gt;/);
const catalog = new Map([
  ['runic', { id: 'runic', name: 'Runic', source: 'Runecrafted', costRule: 'per-level', maxLevel: 3, runes: ['Void', 'Void', 'Tides', 'Aegis', 'Aegis'] }],
  ['upgrade', { id: 'upgrade', name: 'Upgrade', source: 'Runecrafted', costRule: 'once', maxLevel: 5, runes: ['Aegis', 'Aegis', 'Tides', 'Void', 'Stones'] }],
  ['vanilla', { id: 'vanilla', source: 'Vanilla', costMode: 'free', costRule: 'free', maxLevel: 4, runes: [] }],
]);
const plain = value => JSON.parse(JSON.stringify(value));

assert.equal(api.save({
  enchantments: [
    { id: 'runic', level: 3, quantity: 2, acquired: true },
    { id: 'upgrade', level: 5, quantity: 3 },
    { id: 'vanilla', level: 2, quantity: 1 },
    { id: 'removed', quantity: 42 },
  ],
  gems: [{ name: 'Vigor', quantity: 4, acquired: true }, { name: 'Fortitude', quantity: 2 }, { name: 'Removed', quantity: 8 }],
}), true);
assert.equal(saved.size, 1);
assert.equal(saved.has('sss-enchantment-tracker-v1'), true);

const state = api.read(catalog);
assert.deepEqual(plain(state.enchantments), [
  { id: 'runic', level: 3, quantity: 2, acquired: true },
  { id: 'upgrade', level: 1, quantity: 3, acquired: false },
  { id: 'vanilla', level: 2, quantity: 1, acquired: false },
]);
assert.deepEqual(plain(api.totals(state, catalog)), {
  runes: [['Aegis', 18], ['Stones', 3], ['Tides', 9], ['Void', 15]],
  gems: [['Vigor', 4], ['Fortitude', 2]],
});
assert.equal(api.quantity(Infinity), 999);
assert.equal(api.quantity(-3), 1);
assert.equal(api.quantity('4.9'), 4);

const link = { previous: {}, added: {} };
const sync = (counts, edit) => api.syncBuild(state, catalog, link, counts, edit);
const edit = (from, to) => ({ id: 'runic', from, to });
assert.equal(sync({ Vigor: 1 }, edit(3, 1)).updated, true);
assert.deepEqual(plain(state.enchantments.slice(0, 2)), [
  { id: 'runic', level: 3, quantity: 1, acquired: true },
  { id: 'runic', level: 1, quantity: 1, acquired: true },
]);
assert.equal(new Map(api.totals(state, catalog).runes).get('Void'), 11);
assert.equal(state.gems[0].quantity, 4);
assert.equal(state.gems[0].acquired, true);
api.save(state);
assert.deepEqual(plain(api.read(catalog)), plain(state));
const plans = state.enchantments.slice(0, 2).map(row => ({ ...row, enchantment: { name: 'Runic' } }));
const piece = { name: 'Runic', level: 3 };
assert.deepEqual([...api.plannedCopies(plans, [piece]).values()], [1, 0]);
assert.deepEqual([...api.plannedCopies(plans, [piece, { ...piece, level: 1 }]).values()], [1, 1]);

// The planner should only offer unassigned copies, without consuming the wishlist.
const planner = readFileSync('src/catalog-templates/hub_build_planner.html', 'utf8');
const imports = [{ ...plans[0], quantity: 2 }, plans[1]];
const gear = [{ enchants: [piece] }, { enchants: [{ ...piece, level: 1 }] }];
const pending = runInNewContext(
  planner.slice(planner.indexOf('  function pendingImports('), planner.indexOf('  function syncTracker(')) + '\npendingImports',
  { trackedEnchantments: () => imports, trackerAPI: api,
    buildRuneRequirements: () => ({ recipes: gear.flatMap(item => item.enchants) }) },
);
assert.deepEqual(plain(pending()).map(row => [row.level, row.planned, row.quantity]), [[3, 1, 2]]);
gear.push({ enchants: [piece] });
assert.equal(pending().length, 0);
imports.push({ id: 'upgrade', enchantment: { name: 'Upgrade' }, level: 1, quantity: 1 });
assert.deepEqual(plain(pending()).map(row => row.id), ['upgrade']);
gear.pop();
assert.deepEqual(plain(pending()).map(row => row.id), ['runic', 'upgrade']);
assert.deepEqual(imports.map(row => row.quantity), [2, 1, 1]);

const wishlist = {
  enchantments: [{ id: 'runic', level: 1, quantity: 1, acquired: true }],
  gems: [{ name: 'Vigor', quantity: 1 }, { name: 'Fortitude', quantity: 2 }],
};
const direct = { id: 'runic', name: 'Runic', level: 3, donor: false };
const donor = { id: 'upgrade', name: 'Upgrade', level: 1, donor: true };
const plannedBuild = { recipes: [direct, donor, { ...donor, donor: false }], gems: { Vigor: 2, Haste: 1 } };
const before = plain(wishlist);
const extras = api.buildExtras(wishlist, catalog, plannedBuild);
assert.equal(extras.find(row => row.id === 'runic').covered, 1);
assert.equal(extras.filter(row => row.donor).length, 1);
assert.deepEqual(plain(api.totals(wishlist, catalog, extras)), {
  runes: [['Aegis', 10], ['Stones', 2], ['Tides', 5], ['Void', 8]],
  gems: [['Haste', 1], ['Vigor', 2], ['Fortitude', 2]],
});
assert.deepEqual(plain(api.buildExtras(wishlist, catalog, { recipes: [{ ...direct, level: 1 }], gems: { Vigor: 1 } })), []);
assert.deepEqual(plain(api.buildExtras(wishlist, catalog, { recipes: [], gems: {} })), []);
assert.deepEqual(wishlist, before);
assert.equal(api.buildExtras({ enchantments: [], gems: [] }, catalog, {
  recipes: [direct, direct], gems: {},
})[0].quantity, 2);

assert.equal(sync({ Vigor: 1 }).updated, false);
sync({ Vigor: 5, Preservation: 3, Haste: 2 }, edit(1, 2));
assert.equal(state.enchantments[1].acquired, false);
assert.equal(state.gems[0].acquired, false);
assert.deepEqual(plain(api.totals(state, catalog).gems), [['Haste', 2], ['Vigor', 5], ['Preservation', 3], ['Fortitude', 2]]);
sync({ Agility: 1, Preservation: 1 }, edit(2, 3));
assert.deepEqual(plain(state.enchantments[0]), { id: 'runic', level: 3, quantity: 2, acquired: false });
assert.equal(state.enchantments.length, 3);
assert.deepEqual(plain(api.totals(state, catalog).gems), [['Agility', 1], ['Vigor', 4], ['Preservation', 1], ['Fortitude', 2]]);
sync({});
assert.deepEqual(plain(api.totals(state, catalog).gems), [['Vigor', 4], ['Fortitude', 2]]);
state.enchantments.shift();
assert.equal(sync({}, edit(3, 2)).updated, false);
assert.equal(state.enchantments.some(row => row.id === 'runic'), false);
console.log('Planner sync: split levels, check-offs, allocation, storage, gem swaps and manual quantities passed.');

saved.set(api.key, 'corrupted data');
assert.deepEqual(plain(api.read(catalog)), { enchantments: [], gems: [] });
console.log('Enchantment tracker: per-level and one-time recipes, repeat runes, free enchantments, acquired items, gem counts, and storage passed.');
