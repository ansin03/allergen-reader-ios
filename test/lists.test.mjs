import test from 'node:test';
import assert from 'node:assert/strict';
import { dedupe, mergeLists, sameList } from '../src/services/lists.ts';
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

test('old duplicate rows: on wins, in either order', () => {
  assert.equal(out(dedupe(L('Peanuts', '-Peanuts', 'Milk'))), 'Peanuts,Milk');
  assert.equal(out(mergeLists(L('Peanuts', '-Peanuts'), L('Peanuts', 'Kiwi'), L('-Peanuts', 'Peanuts'))), 'Peanuts,Kiwi');
  assert.equal(dedupe([{ ...L('Soy')[0], severity: 'mild' }, L('-Soy')[0]])[0].severity, 'fatal');
});
test('random lists with duplicates: nothing on is lost unless this phone or the other changed it, and saving settles', () => {
  const N = ['A', 'B', 'C', 'D'];
  const rnd = () => Array.from({ length: Math.floor(Math.random() * 6) }, () => L((Math.random() < 0.5 ? '-' : '') + N[Math.floor(Math.random() * 4)])[0]);
  const on = (l, n) => l.some(a => a.name === n && a.enabled), has = (l, n) => l.some(a => a.name === n);
  for (let i = 0; i < 50000; i++) {
    const [b, m, t] = [rnd(), rnd(), rnd()], r = mergeLists(b, m, t);
    for (const n of N) {
      if (on(m, n) && on(t, n)) assert.ok(on(r, n));
      if (!on(b, n) && (on(m, n) || on(t, n))) assert.ok(on(r, n));
    }
    assert.ok(sameList(mergeLists(r, r, r), r));
    assert.equal(new Set(r.map(a => a.name)).size, r.length);
  }
});
