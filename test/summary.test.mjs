import test from 'node:test';
import assert from 'node:assert/strict';
import { getVerdict } from '../src/services/verdict.ts';
import { advice, foundNames, headline, statusOf } from '../src/services/summary.ts';

const LIST = [['Gluten', 'mild'], ['Dairy', 'intolerance'], ['Peanuts', 'fatal'], ['Tree Nuts', 'fatal'], ['Sesame', 'mild'], ['Soy', 'mild', false]]
  .map(([name, severity, enabled = true]) => ({ id: name, name, severity, enabled, emoji: '' }));
const scan = (o = {}) => ({ ingredients: ['sugar'], detectedAllergens: [], traceAllergens: [], originalLanguage: 'English', safetyRating: 'safe',
  checkedAllergens: LIST.filter(a => a.enabled).map(a => a.name), timestamp: 1, ...o });
const has = (ingredient, ...matchedAllergens) => ({ ingredient, matchedAllergens, explanation: '' });
const may = (...allergens) => ({ allergens, warning: `May contain ${allergens.join(', ')}` });
const say = o => { const v = getVerdict(scan(o), LIST); return [headline(v, LIST), advice(v, LIST), v.rating]; };

test('most serious allergen comes first', () => {
  assert.equal(say({ safetyRating: 'danger', detectedAllergens: [has('wheat', 'gluten'), has('hazelnut', 'tree nuts')] })[0], 'Contains Tree Nuts and Gluten');
});
test('a trace is never described as an ingredient', () => {
  const [title, text, rating] = say({ safetyRating: 'warning', traceAllergens: [may('Peanuts')] });
  assert.equal(rating, 'danger');
  assert.equal(title, 'May contain Peanuts');
  assert.match(text, /traces/);
});
test('a fatal trace next to a mild ingredient is named', () => {
  const [title, text] = say({ safetyRating: 'danger', detectedAllergens: [has('wheat', 'Gluten')], traceAllergens: [may('Peanuts')] });
  assert.equal(title, 'Contains Gluten');
  assert.equal(text, "It may also contain Peanuts, which you marked as fatal. Don't eat this.");
});
test('anything fatal always says not to eat it, and anything found is always named or counted', () => {
  const names = LIST.map(a => a.name);
  for (let i = 0; i < 20000; i++) {
    const some = () => names.filter(() => Math.random() < 0.25);
    const [d, t] = [some(), some()];
    const v = getVerdict(scan({ safetyRating: 'danger', detectedAllergens: d.map(n => has(n.toLowerCase(), n)), traceAllergens: t.length ? [may(...t)] : [] }), LIST);
    if (v.rating !== 'danger' && v.rating !== 'warning') continue;
    const { contains, traces } = foundNames(v, LIST), title = headline(v, LIST), text = advice(v, LIST);
    assert.ok(!title.includes('Soy') && !text.includes('Soy'), 'switched off');
    assert.ok(contains.length + traces.length > 0);
    for (const n of ['Peanuts', 'Tree Nuts']) if ([...contains, ...traces].includes(n)) assert.ok(text.includes(n) && text.includes("Don't eat this"), text);
    if (contains.length > 0) assert.match(title, /^Contains/); else assert.match(title, /^May contain/);
  }
});
test('statuses', () => {
  assert.equal(statusOf(getVerdict(scan(), LIST)), 'safe');
  assert.equal(statusOf(getVerdict(scan({ checkedAllergens: ['Gluten'] }), LIST)), 'rescan');
  assert.equal(statusOf(getVerdict(scan(), LIST.map(a => ({ ...a, enabled: false })))), 'none');
  assert.equal(statusOf(getVerdict(scan({ ingredientsVisible: false }), LIST)), 'unknown');
});
