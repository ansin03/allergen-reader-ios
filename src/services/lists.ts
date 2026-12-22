import type { Allergen } from '../types';

export const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();
const same = (a?: Allergen, b?: Allergen) => (!a && !b) || (!!a && !!b && a.enabled === b.enabled && a.severity === b.severity);

export function sameList(a: Allergen[], b: Allergen[]): boolean {
  const keys = new Set([...a, ...b].map(x => nameKey(x.name)));
  const find = (l: Allergen[], k: string) => l.find(x => nameKey(x.name) === k);
  return a.length === b.length && [...keys].every(k => same(find(a, k), find(b, k)));
}

/**
 * Combine this phone's list with one that may have been changed elsewhere.
 * `base` is the last list both sides agreed on, so we can tell a deliberate
 * change from an old copy. If both sides changed the same allergen, it stays
 * on the list, and stays switched on if either side has it on.
 */
export function mergeLists(base: Allergen[], mine: Allergen[], theirs: Allergen[]): Allergen[] {
  const map = (l: Allergen[]) => new Map(l.map(a => [nameKey(a.name), a]));
  const [b, m, t] = [map(base), map(mine), map(theirs)];
  return [...new Set([...m.keys(), ...t.keys()])].flatMap(k => {
    const [was, here, there] = [b.get(k), m.get(k), t.get(k)];
    if (same(was, here)) return there ? [here ? { ...here, enabled: there.enabled, severity: there.severity } : there] : [];
    if (same(was, there)) return here ? [here] : [];
    if (!here || !there) return [(here ?? there)!];
    return [{ ...here, enabled: here.enabled || there.enabled }];
  });
}
