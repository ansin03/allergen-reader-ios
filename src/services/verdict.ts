import type { Allergen, AllergenSeverity, DetectedAllergen, ScanResult, TraceAllergen } from '../types';
import { resolveTerm, scanText } from './matching.ts';

const RANK: Record<AllergenSeverity, number> = { mild: 0, intolerance: 1, fatal: 2 };

/** The most serious severity among these names, counting only allergens that are switched on. */
export function highestSeverity(names: string[], allergens: Allergen[]): AllergenSeverity {
  const wanted = names.map(n => n.toLowerCase());
  return allergens
    .filter(a => a.enabled && wanted.includes(a.name.toLowerCase()))
    .reduce<AllergenSeverity>((top, a) => (RANK[a.severity] > RANK[top] ? a.severity : top), 'mild');
}

export interface Verdict {
  rating: 'safe' | 'warning' | 'danger' | 'unknown';
  /** Why the rating is unknown. */
  reason?: 'unreadable' | 'unverified' | 'notChecked' | 'noAllergens';
  /** Allergens switched on now that this scan did not look for. */
  notChecked: string[];
  detected: DetectedAllergen[];
  traces: TraceAllergen[];
}

/** getVerdict, remembered per scan until the allergen list changes. For screens that rate many scans. */
const remembered = new WeakMap<ScanResult, { allergens: Allergen[]; verdict: Verdict }>();
export function getVerdictCached(result: ScanResult, allergens: Allergen[]): Verdict {
  const hit = remembered.get(result);
  if (hit && hit.allergens === allergens) return hit.verdict;
  const verdict = getVerdict(result, allergens);
  remembered.set(result, { allergens, verdict });
  return verdict;
}

/**
 * The single source of truth for what a scan means for the current allergen
 * list. Result, Home and History all use this, so they can't disagree.
 */
export function getVerdict(result: ScanResult, allergens: Allergen[]): Verdict {
  const enabled = allergens.filter(a => a.enabled).map(a => a.name);
  const lower = (names: string[]) => names.map(n => n.toLowerCase());
  const isEnabled = (name: string) => lower(enabled).includes(name.toLowerCase());
  // Older or damaged saved scans can be missing any of these fields.
  const ingredients = (Array.isArray(result.ingredients) ? result.ingredients : []).filter(i => typeof i === 'string');
  const aiDetected = (Array.isArray(result.detectedAllergens) ? result.detectedAllergens : [])
    .map(d => ({ ...d, ingredient: d?.ingredient ?? '', matchedAllergens: d?.matchedAllergens ?? [] }));
  const aiTraces = (Array.isArray(result.traceAllergens) ? result.traceAllergens : [])
    .map(t => ({ ...t, warning: t?.warning ?? '', allergens: t?.allergens ?? [] }));

  const detected = aiDetected.filter(d => d.matchedAllergens.some(isEnabled));
  const traces = aiTraces.filter(t => t.allergens.some(isEnabled));

  // Second check: read the label text ourselves for anything the AI missed.
  for (const hit of scanText([...ingredients, result.translation ?? ''], enabled)) {
    const same = detected.filter(d => d.ingredient.toLowerCase() === hit.text.toLowerCase());
    const known = lower(hit.trace ? [...detected.flatMap(d => d.matchedAllergens), ...traces.flatMap(t => t.allergens)]
      : ingredients.includes(hit.text) ? same.flatMap(d => d.matchedAllergens) : detected.flatMap(d => d.matchedAllergens));
    const missed = hit.names.filter(n => !known.includes(n.toLowerCase()));
    if (missed.length === 0) continue;
    if (hit.trace) traces.push({ allergens: missed, warning: hit.text });
    else detected.push({ ingredient: hit.text, matchedAllergens: missed, explanation: `The label text mentions ${missed.join(', ')}.` });
  }

  // Scans saved before this was recorded have no list, so nothing can be assumed.
  const checked = Array.isArray(result.checkedAllergens) ? lower(result.checkedAllergens) : null;
  const notChecked = checked ? enabled.filter(n => !checked.includes(n.toLowerCase())) : enabled;
  const verdict = (rating: Verdict['rating'], reason?: Verdict['reason']): Verdict => ({ rating, reason, notChecked, detected, traces });

  if (result.ingredientsVisible === false) return verdict('unknown', result.unverified ? 'unverified' : 'unreadable');
  if (detected.length > 0) return verdict('danger');
  if (traces.some(t => highestSeverity(t.allergens, allergens) === 'fatal')) return verdict('danger');
  if (traces.length > 0) return verdict('warning');
  if (ingredients.length === 0 || result.imageIssue) return verdict('unknown', 'unreadable');
  // Nothing to compare the label with is not the same as safe.
  if (enabled.length === 0) return verdict('unknown', 'noAllergens');

  // Nothing matched, but the AI flagged the product. That is only fine if every
  // flag is for an allergen that was on the list then and is switched off now.
  const flags = [...aiDetected.map(d => d.matchedAllergens), ...aiTraces.map(t => t.allergens)];
  const accountedFor = [...lower(allergens.map(a => a.name)), ...(checked ?? [])];
  const allSwitchedOff = flags.length > 0 && flags.every(names =>
    names.length > 0 && names.every(n => accountedFor.includes(n.toLowerCase()) && resolveTerm(n, enabled).length === 0));
  if (result.hasUnmatchedFlags || (result.safetyRating !== 'safe' && !allSwitchedOff)) return verdict('unknown', 'unverified');
  if (notChecked.length > 0) return verdict('unknown', 'notChecked');
  return verdict('safe');
}
