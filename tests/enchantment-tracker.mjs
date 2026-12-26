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
const catalog = new Map([
  ['runic', { id: 'runic', source: 'Runecrafted', costRule: 'per-level', maxLevel: 3, runes: ['Void', 'Void', 'Tides', 'Aegis', 'Aegis'] }],
  ['upgrade', { id: 'upgrade', source: 'Runecrafted', costRule: 'once', maxLevel: 5, runes: ['Aegis', 'Aegis', 'Tides', 'Void', 'Stones'] }],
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
