import type { Allergen, AllergenSeverity } from '../types';
import type { Verdict } from './verdict';

/** How a scan is shown in lists. `rescan` and `none` are both "unknown" results with a clearer label. */
export type Status = Verdict['rating'] | 'rescan' | 'none';

export function statusOf(v: Verdict): Status {
  return v.reason === 'notChecked' ? 'rescan' : v.reason === 'noAllergens' ? 'none' : v.rating;
}

export const STATUS_LABEL: Record<Status, string> = {
  danger: 'Danger', warning: 'Caution', safe: 'Nothing flagged', unknown: 'Unknown', rescan: 'Scan again', none: 'Not checked',
};

export const andList = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
export const orList = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}`);

const RANK: Record<AllergenSeverity, number> = { fatal: 0, intolerance: 1, mild: 2 };

/** The user's own allergens that were found in the ingredients, and those only named as possible traces. Most serious first. */
export function foundNames(v: Verdict, allergens: Allergen[]): { contains: string[]; traces: string[] } {
  const enabled = allergens.filter(a => a.enabled).sort((a, b) => RANK[a.severity] - RANK[b.severity]).map(a => a.name);
  const pick = (names: string[]) => { const l = names.map(n => n.toLowerCase()); return enabled.filter(n => l.includes(n.toLowerCase())); };
  const contains = pick(v.detected.flatMap(d => d.matchedAllergens));
  return { contains, traces: pick(v.traces.flatMap(t => t.allergens)).filter(n => !contains.includes(n)) };
}

/** The one-line answer for a danger or warning result. Never says "contains" for something that is only a trace. */
export function headline(v: Verdict, allergens: Allergen[]): string {
  const { contains, traces } = foundNames(v, allergens);
  const say = (verb: string, names: string[]) => `${verb} ${names.length > 3 ? `${names.length} things you avoid` : andList(names)}`;
  if (contains.length > 0) return say('Contains', contains);
  if (traces.length > 0) return say('May contain', traces);
  return v.rating === 'safe' ? 'Nothing flagged' : 'Read this label yourself';
}

/** What to do about it. A fatal allergen always gets named, even if it is only a possible trace next to a milder ingredient. */
export function advice(v: Verdict, allergens: Allergen[]): string {
  const { contains, traces } = foundNames(v, allergens);
  const fatal = (names: string[]) => names.filter(n => allergens.some(a => a.enabled && a.name === n && a.severity === 'fatal'));
  const [inside, trace] = [fatal(contains), fatal(traces)];
  const marked = (names: string[]) => `${andList(names)}, which you marked as fatal.`;
  if (inside.length > 0) return `You marked ${andList(inside)} as fatal. Don't eat this.${trace.length > 0 ? ` It may also contain ${marked(trace)}` : ''}`;
  if (trace.length > 0 && contains.length > 0) return `It may also contain ${marked(trace)} Don't eat this.`;
  if (trace.length > 0) return `You marked ${andList(trace)} as fatal, and traces can be enough to cause a reaction. Don't eat this.`;
  if (contains.length > 0) return traces.length > 0 ? `It may also contain ${andList(traces)}.` : 'This is on your list of things to avoid.';
  return "It isn't an ingredient, but the label warns that traces are possible.";
}
