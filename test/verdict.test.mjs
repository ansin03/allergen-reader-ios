import test from 'node:test';
import assert from 'node:assert/strict';
import { getVerdict, highestSeverity } from '../src/services/verdict.ts';

const A = (name, severity = 'fatal', enabled = true) => ({ id: name, name, severity, enabled, emoji: '' });
const ALL = ['Peanuts', 'Dairy', 'Tree Nuts', 'Eggs', 'Gluten', 'Soy', 'Fish', 'Shellfish'];
const scan = over => ({ ingredients: ['sugar'], detectedAllergens: [], traceAllergens: [], ingredientsVisible: true, safetyRating: 'safe', originalLanguage: 'English', timestamp: 0, checkedAllergens: ALL, ...over });
const trace = (...allergens) => ({ safetyRating: 'warning', traceAllergens: [{ allergens, warning: '' }] });
const found = (ingredient, ...matchedAllergens) => ({ safetyRating: 'danger', ingredients: [ingredient], detectedAllergens: [{ ingredient, matchedAllergens, explanation: '' }] });
const peanuts = [A('Peanuts')];

for (const [name, over, list, rating, reason] of [
  ['clean label', {}, peanuts, 'safe'],
  ['direct match', found('peanut butter', 'Peanuts'), peanuts, 'danger'],
  ['missed by the AI', { ingredients: ['peanut oil'] }, peanuts, 'danger'],
  ['fatal trace', trace('Peanuts'), peanuts, 'danger'],
  ['mild trace', trace('Dairy'), [A('Dairy', 'mild')], 'warning'],
  ['mild listed before fatal', trace('Dairy', 'Peanuts'), [A('Dairy', 'mild'), A('Peanuts')], 'danger'],
  ['fatal listed before mild', trace('Peanuts', 'Dairy'), [A('Dairy', 'mild'), A('Peanuts')], 'danger'],
  ['fatal but switched off', trace('Peanuts', 'Dairy'), [A('Dairy', 'mild'), A('Peanuts', 'fatal', false)], 'warning'],
  ['flag we cannot match', found('cacahuetes', 'cacahuetes'), peanuts, 'unknown', 'unverified'],
  ['danger with nothing listed', { safetyRating: 'danger' }, peanuts, 'unknown', 'unverified'],
  ['server could not verify', { ingredientsVisible: false, unverified: true, safetyRating: 'unknown' }, peanuts, 'unknown', 'unverified'],
  ['no ingredients read', { ingredients: [] }, peanuts, 'unknown'],
  ['only flag is for a switched-off allergen', found('leche', 'Dairy'), [A('Peanuts'), A('Dairy', 'mild', false)], 'safe'],
  ['old saved scan with missing fields', { detectedAllergens: null, traceAllergens: undefined, checkedAllergens: undefined }, peanuts, 'unknown', 'notChecked'],
  ['allergen added after the scan', {}, [A('Peanuts'), A('Sesame')], 'unknown', 'notChecked'],
  ['added after the scan, but the text shows it', { ingredients: ['tahini'] }, [A('Sesame')], 'danger'],
  ['list cut off, AI says safe', { imageIssue: 'incomplete' }, peanuts, 'unknown', 'unreadable'],
  ['only in the translation', { translation: 'Sugar, peanuts' }, peanuts, 'danger'],
  ['matched allergen switched off, another flag never matched', { ...found('lait', 'Dairy'), hasUnmatchedFlags: true }, [A('Peanuts'), A('Dairy', 'mild', false)], 'unknown', 'unverified'],
  ['no allergens switched on', {}, [A('Peanuts', 'fatal', false)], 'unknown', 'noAllergens'],
  ['flag for an allergen since removed', { ...found('leche', 'Dairy') }, peanuts, 'safe'],
]) test(name, () => {
  const v = getVerdict(scan(over), list);
  assert.equal(v.rating, rating);
  if (reason) assert.equal(v.reason, reason);
});

const rate = (over, list) => getVerdict(scan(over), list);
test('every allergen in one ingredient is reported', () => {
  const both = [A('Dairy', 'mild'), A('Peanuts')];
  assert.deepEqual(rate({ ingredients: ['chocolate (milk, peanuts)'] }, both).detected[0].matchedAllergens, ['Dairy', 'Peanuts']);
  const v = rate(found('filling (milk, peanuts)', 'Dairy'), both);
  assert.deepEqual(v.detected.flatMap(d => d.matchedAllergens), ['Dairy', 'Peanuts']);
});
test('plain "nuts" counts for peanuts and tree nuts', () => {
  assert.equal(rate({ ingredients: ['nuts'] }, [A('Tree Nuts')]).rating, 'danger');
  assert.equal(rate({ ingredients: ['mixed nuts'] }, peanuts).rating, 'danger');
  assert.equal(rate({ ingredients: ['tree nuts'] }, peanuts).rating, 'safe');
});
test('cocoa butter and coconut milk are not dairy, but added milk still is', () => {
  const dairy = [A('Dairy')];
  assert.equal(rate({ ingredients: ['cocoa butter', 'coconut milk', 'peanut butter'] }, dairy).rating, 'safe');
  assert.equal(rate({ ingredients: ['cocoa butter (milk)'] }, dairy).rating, 'danger');
  assert.equal(rate({ ingredients: ['butter'] }, dairy).rating, 'danger');
});
test('a damaged saved scan does not crash', () => {
  assert.doesNotThrow(() => rate({ detectedAllergens: [{ }], traceAllergens: [{ }], ingredients: null }, peanuts));
});

test('plurals and less common words are caught', () => {
  for (const [word, allergen] of [['soybeans', 'Soy'], ['almonds', 'Tree Nuts'], ['anchovies', 'Fish'], ['langoustine', 'Shellfish'], ['nougat', 'Tree Nuts']])
    assert.equal(rate({ ingredients: [word] }, [A(allergen)]).rating, 'danger', word);
  for (const word of ['eggplant', 'nutmeg', 'coconut water', 'buckwheat'])
    assert.equal(rate({ ingredients: [word] }, [A('Eggs'), A('Peanuts'), A('Gluten')]).rating, 'safe', word);
});

test('severity tag uses the most serious match', () => {
  assert.equal(highestSeverity(['Dairy', 'Peanuts'], [A('Dairy', 'mild'), A('Peanuts')]), 'fatal');
});
