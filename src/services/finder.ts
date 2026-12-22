import type { Allergen } from '../types';

export interface Restaurant {
  name: string;
  source: string;
  copiedOn: string;
  verified: boolean;
  covers: string;
  note: string;
  peanutOil: boolean;
  menu: Record<string, string[]>; // section -> "Item name|letters"
}

const NAMES: Record<string, string> = {
  m: 'Milk', e: 'Egg', p: 'Peanut', t: 'Tree nuts', w: 'Wheat', s: 'Soy', x: 'Sesame', f: 'Fish',
};
export const STANDARD = ['Milk', 'Egg', 'Peanut', 'Tree nuts', 'Wheat', 'Soy', 'Sesame', 'Fish', 'Shellfish'];

// The app's allergen names -> the names restaurants use. Gluten is deliberately
// absent: restaurant tables report wheat, which does not cover barley or rye.
const ALIASES: Record<string, string> = {
  dairy: 'Milk', milk: 'Milk', eggs: 'Egg', egg: 'Egg', peanuts: 'Peanut', peanut: 'Peanut',
  'tree nuts': 'Tree nuts', wheat: 'Wheat', soy: 'Soy', sesame: 'Sesame', fish: 'Fish', shellfish: 'Shellfish',
};

/** What to pre-select from the user's saved list. Names we can't map are kept, never dropped. */
export function avoidFromProfile(allergens: Allergen[]): string[] {
  return [...new Set(allergens.filter(a => a.enabled).map(a => ALIASES[a.name.trim().toLowerCase()] ?? a.name.trim()))];
}

export interface FoundItem { section: string; name: string; contains: string[]; conflicts: string[] }
export interface FinderResult { uncovered: string[]; fits: FoundItem[]; leftOut: FoundItem[] }

/** If the table doesn't report something the user avoids, return no items at all. */
export function findItems(r: Restaurant, avoid: string[], query = ''): FinderResult {
  const covered = [...r.covers].map(c => NAMES[c]);
  const uncovered = avoid.filter(a => !covered.includes(a));
  if (uncovered.length > 0) return { uncovered, fits: [], leftOut: [] };
  const q = query.trim().toLowerCase();
  const items = Object.entries(r.menu).flatMap(([section, rows]) => rows.map(row => {
    const [name, letters] = row.split('|');
    const contains = [...letters].map(c => {
      if (!NAMES[c]) throw new Error(`Unknown allergen letter "${c}" for ${name}`);
      return NAMES[c];
    });
    return { section, name, contains, conflicts: contains.filter(c => avoid.includes(c)) };
  })).filter(i => i.name.toLowerCase().includes(q));
  return { uncovered, fits: items.filter(i => i.conflicts.length === 0), leftOut: items.filter(i => i.conflicts.length > 0) };
}
