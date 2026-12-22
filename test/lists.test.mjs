import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeLists, sameList } from '../src/services/lists.ts';
const L = (...names) => names.map(n => ({ id: n, name: n.replace(/^-/, ''), enabled: !n.startsWith('-'), severity: 'fatal', emoji: '' }));
const out = l => l.map(a => (a.enabled ? '' : '-') + a.name).join();
for (const [name, base, mine, theirs, want] of [
  ['both phones added something', L('Peanuts'), L('Peanuts', 'Kiwi'), L('Peanuts', 'Sesame'), 'Peanuts,Kiwi,Sesame'],
  ['deleted here, untouched there', L('Peanuts', 'Soy'), L('Peanuts'), L('Peanuts', 'Soy'), 'Peanuts'],
  ['deleted there, untouched here', L('Peanuts', 'Soy'), L('Peanuts', 'Soy'), L('Peanuts'), 'Peanuts'],
  ['switched off here', L('Soy'), L('-Soy'), L('Soy'), '-Soy'],
  ['switched on there', L('-Soy'), L('-Soy'), L('Soy'), 'Soy'],
  ['deleted there, switched on here: kept', L('-Soy'), L('Soy'), [], 'Soy'],
  ['no shared history, one side on: on', [], L('-Soy'), L('Soy'), 'Soy'],
  ['same name typed differently', L(), L('Tree Nuts'), L('tree  nuts'), 'Tree Nuts'],
  ['everything removed here', L('Soy'), [], L('Soy'), ''],
]) test(name, () => assert.equal(out(mergeLists(base, mine, theirs)), want));
test('sameList ignores order and ids', () => {
  assert.equal(sameList(L('A', 'B'), L('B', 'A')), true);
  assert.equal(sameList(L('A'), L('-A')), false);
});
