import test from 'node:test';
import assert from 'node:assert/strict';
import { avoidFromProfile, findItems } from '../src/services/finder.ts';
import { RESTAURANTS } from '../src/data/restaurants.ts';
const cfa = RESTAURANTS[0];
const A = (name, enabled = true) => ({ id: name, name, enabled, severity: 'fatal', emoji: '' });

test('no milk, egg or tree nuts', () => {
  const r = findItems(cfa, ['Milk', 'Egg', 'Tree nuts']);
  assert.equal(r.fits.length, 8);
  assert.equal(r.fits.length + r.leftOut.length, 52);
  assert.ok(r.fits.every(i => !i.contains.some(c => ['Milk', 'Egg', 'Tree nuts'].includes(c))));
});
test('an allergen the table does not report gives no items', () => {
  for (const a of ['Shellfish', 'Gluten', 'Palm Oil']) {
    const r = findItems(cfa, ['Milk', a]);
    assert.deepEqual(r.uncovered, [a]);
    assert.equal(r.fits.length, 0);
  }
});
test('saved list is mapped, and unknown names are kept', () => {
  assert.deepEqual(avoidFromProfile([A('Dairy'), A('Eggs'), A('Soy', false), A('Gluten'), A('Palm Oil')]), ['Milk', 'Egg', 'Gluten', 'Palm Oil']);
});
