import test from 'node:test';
import assert from 'node:assert/strict';
import { getVerdict, highestSeverity } from '../src/services/verdict.ts';

const A = (name, severity = 'fatal', enabled = true) => ({ id: name, name, severity, enabled, emoji: '' });
const scan = over => ({ ingredients: ['sugar'], detectedAllergens: [], traceAllergens: [], ingredientsVisible: true, safetyRating: 'safe', originalLanguage: 'English', timestamp: 0, ...over });
const trace = (...allergens) => ({ safetyRating: 'warning', traceAllergens: [{ allergens, warning: '' }] });
const found = (ingredient, ...matchedAllergens) => ({ safetyRating: 'danger', ingredients: [ingredient], detectedAllergens: [{ ingredient, matchedAllergens, explanation: '' }] });
const peanuts = [A('Peanuts')];

for (const [name, over, list, rating, unverified = false] of [
  ['clean label', {}, peanuts, 'safe'],
  ['direct match', found('peanut butter', 'Peanuts'), peanuts, 'danger'],
  ['missed by the AI', { ingredients: ['peanut oil'] }, peanuts, 'danger'],
  ['fatal trace', trace('Peanuts'), peanuts, 'danger'],
  ['mild trace', trace('Dairy'), [A('Dairy', 'mild')], 'warning'],
  ['mild listed before fatal', trace('Dairy', 'Peanuts'), [A('Dairy', 'mild'), A('Peanuts')], 'danger'],
  ['fatal listed before mild', trace('Peanuts', 'Dairy'), [A('Dairy', 'mild'), A('Peanuts')], 'danger'],
  ['fatal but switched off', trace('Peanuts', 'Dairy'), [A('Dairy', 'mild'), A('Peanuts', 'fatal', false)], 'warning'],
  ['flag we cannot match', found('cacahuetes', 'cacahuetes'), peanuts, 'unknown', true],
  ['danger with nothing listed', { safetyRating: 'danger' }, peanuts, 'unknown', true],
  ['server could not verify', { ingredientsVisible: false, unverified: true, safetyRating: 'unknown' }, peanuts, 'unknown', true],
  ['no ingredients read', { ingredients: [] }, peanuts, 'unknown'],
  ['only flag is for a switched-off allergen', found('leche', 'Dairy'), [A('Peanuts'), A('Dairy', 'mild', false)], 'safe'],
  ['old saved scan with missing fields', { detectedAllergens: null, traceAllergens: undefined }, peanuts, 'safe'],
]) test(name, () => {
  const v = getVerdict(scan(over), list);
  assert.equal(v.rating, rating);
  assert.equal(v.unverified, unverified);
});

test('severity tag uses the most serious match', () => {
  assert.equal(highestSeverity(['Dairy', 'Peanuts'], [A('Dairy', 'mild'), A('Peanuts')]), 'fatal');
});
