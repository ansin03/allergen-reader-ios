import type { Allergen, AllergenSeverity, DetectedAllergen, ScanResult, TraceAllergen } from '../types';

const CLIENT_SYNONYMS: Record<string, string[]> = {
  'peanuts':   ['peanut', 'peanut flour', 'peanut butter', 'peanut oil', 'peanut protein', 'groundnut', 'groundnuts', 'ground nut', 'arachis oil', 'monkey nuts', 'mixed nuts', 'beer nuts'],
  'dairy':     ['milk', 'whey', 'casein', 'caseinate', 'lactose', 'butter', 'cream', 'cheese', 'yogurt', 'yoghurt', 'lactalbumin', 'lactoglobulin', 'ghee', 'kefir', 'milk protein', 'whey protein', 'milk solids', 'milk powder', 'buttermilk', 'butterfat', 'curds', 'lactulose', 'nougat', 'recaldent'],
  'gluten':    ['wheat', 'barley', 'rye', 'oats', 'spelt', 'semolina', 'malt', 'triticale', 'durum', 'farro', 'kamut', 'seitan', 'bulgur', 'couscous', 'einkorn', 'emmer', 'oat flour', 'triticum', 'hordeum', 'secale', 'avena'],
  'eggs':      ['egg', 'albumin', 'albumen', 'mayonnaise', 'meringue', 'ovalbumin', 'lysozyme', 'ovomucin', 'ovomucoid', 'ovovitellin', 'silici albuminate', 'livetin', 'vitellin', 'e1105'],
  'soy':       ['soya', 'soybean', 'soy protein', 'soy flour', 'soy milk', 'tofu', 'tempeh', 'miso', 'edamame', 'tamari', 'shoyu', 'soy lecithin', 'tvp', 'textured vegetable protein', 'kinako', 'okara'],
  'tree nuts': ['almond', 'cashew', 'walnut', 'pecan', 'pistachio', 'hazelnut', 'macadamia', 'brazil nut', 'pine nut', 'chestnut', 'coconut', 'praline', 'marzipan', 'hickory nut', 'beechnut', 'shea nut', 'gianduja', 'nougat'],
  'shellfish': ['crustacean', 'crustaceans', 'shrimp', 'prawn', 'crab', 'lobster', 'crayfish', 'scampi', 'krill', 'langoustine', 'barnacle'],
  'fish':      ['cod', 'salmon', 'tuna', 'halibut', 'anchovy', 'sardine', 'mackerel', 'herring', 'trout', 'haddock', 'tilapia', 'pollock', 'fish sauce', 'surimi', 'bass', 'flounder', 'anchovies', 'catfish', 'mahi', 'pike', 'perch', 'snapper', 'swordfish', 'worcestershire sauce', 'caesar dressing', 'bouillabaisse', 'imitation crab'],
  'sesame':    ['sesame', 'tahini', 'sesame oil', 'sesame seed', 'gingelly', 'til', 'benne'],
  'mustard':   ['mustard', 'mustard seed', 'mustard powder', 'mustard oil'],
  'celery':    ['celery', 'celeriac', 'celery seed', 'celery salt'],
  'lupin':     ['lupin', 'lupine', 'lupin flour', 'lupin bean'],
  'sulphites': ['sulphite', 'sulfite', 'sulfites', 'sulphur dioxide', 'sulfur dioxide', 'sodium sulphite', 'sodium sulfite', 'sodium metabisulphite', 'sodium metabisulfite', 'e220', 'e221', 'e222', 'e223', 'e224', 'sodium bisulphite', 'sodium bisulfite', 'potassium bisulphite', 'potassium bisulfite', 'potassium metabisulphite', 'potassium metabisulfite', 'e225', 'e226', 'e227', 'e228'],
  'molluscs':  ['mollusc', 'mollusk', 'mollusks', 'squid', 'octopus', 'clam', 'oyster', 'mussel', 'scallop', 'abalone', 'cuttlefish', 'snail', 'escargot', 'whelk', 'periwinkle'],
};

function matchesWholeWord(ingredientText: string, allergenName: string): boolean {
  const escaped = allergenName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Also accept the plural: "almond" has to match "almonds".
  const regex = new RegExp(`(?<![a-zA-Z])${escaped}(?:e?s)?(?![a-zA-Z])`, 'i');
  return regex.test(ingredientText);
}

// Contain a dairy word but are not dairy.
const NOT_DAIRY = /\b(?:cocoa|cacao|shea|peanut|almond|cashew|nut|seed|apple) butter\b|\b(?:coconut|almond|oat|rice|soy|soya|cashew|hemp) (?:milk|cream|yogurt|yoghurt)\b|\bcream of tartar\b/gi;
// "nuts" on its own, not "tree nuts", "pine nuts" or "nut-free".
const PLAIN_NUTS = /(?<![a-z])(?<!(?:tree|pine|brazil|ground|monkey|beer|hickory|macadamia|shea|tiger)[ -])nuts?(?![a-z]|[ -]free)/i;

function ingredientMatchesAllergen(ingredient: string, allergenName: string): boolean {
  const key = allergenName.toLowerCase();
  if (key === 'dairy') ingredient = ingredient.replace(NOT_DAIRY, ' ');
  if ((key === 'peanuts' || key === 'tree nuts') && PLAIN_NUTS.test(ingredient)) return true;
  if (matchesWholeWord(ingredient, key)) return true;
  const root = key.replace(/s$/, '');
  if (root.length >= 3 && matchesWholeWord(ingredient, root)) return true;
  return (CLIENT_SYNONYMS[key] ?? []).some(s => matchesWholeWord(ingredient, s));
}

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
  /** True when something was flagged that we could not match, so "safe" can't be trusted. */
  unverified: boolean;
  detected: DetectedAllergen[];
  traces: TraceAllergen[];
}

/**
 * The single source of truth for what a scan means for the current allergen
 * list. Result, Home and History all use this, so they can't disagree.
 */
export function getVerdict(result: ScanResult, allergens: Allergen[]): Verdict {
  const enabled = allergens.filter(a => a.enabled);
  const enabledNames = enabled.map(a => a.name.toLowerCase());
  const listedNames = allergens.map(a => a.name.toLowerCase());
  // Older saved scans can be missing these fields.
  const ingredients = result.ingredients ?? [];
  const aiDetected = (Array.isArray(result.detectedAllergens) ? result.detectedAllergens : [])
    .map(d => ({ ...d, ingredient: d.ingredient ?? '', matchedAllergens: d.matchedAllergens ?? [] }));
  const aiTraces = (Array.isArray(result.traceAllergens) ? result.traceAllergens : [])
    .map(t => ({ ...t, allergens: t.allergens ?? [] }));

  const detected = aiDetected.filter(d => d.matchedAllergens.some(m => enabledNames.includes(m.toLowerCase())));
  const traces = aiTraces.filter(t => t.allergens.some(a => enabledNames.includes(a.toLowerCase())));

  // Second check: look for allergens in the ingredient text that the AI missed.
  // One ingredient can hold several allergens, so each allergen is checked.
  for (const ingredient of ingredients) {
    const key = ingredient.toLowerCase();
    const known = detected.filter(d => d.ingredient.toLowerCase() === key).flatMap(d => d.matchedAllergens.map(m => m.toLowerCase()));
    const missed = enabled.map(a => a.name).filter(n => !known.includes(n.toLowerCase()) && ingredientMatchesAllergen(ingredient, n));
    if (missed.length > 0) {
      detected.push({ ingredient, matchedAllergens: missed, explanation: `Contains ${missed.join(', ')} (detected by ingredient scan)` });
    }
  }

  const verdict = (rating: Verdict['rating'], unverified = false): Verdict => ({ rating, unverified, detected, traces });

  if (result.ingredientsVisible === false) return verdict('unknown', result.unverified === true);
  if (detected.length > 0) return verdict('danger');
  if (traces.some(t => highestSeverity(t.allergens, allergens) === 'fatal')) return verdict('danger');
  if (traces.length > 0) return verdict('warning');
  if (ingredients.length === 0) return verdict('unknown');

  // Nothing matched, but the AI flagged the product. That is only fine if every
  // flag is for an allergen the user has on their list and has switched off.
  // With nothing switched on, the user was already warned before scanning.
  const flagged = [...aiDetected.map(d => d.matchedAllergens), ...aiTraces.map(t => t.allergens)];
  const allSwitchedOff = flagged.length > 0
    && flagged.every(names => names.length > 0 && names.every(n => listedNames.includes(n.toLowerCase())));
  if (enabled.length > 0 && result.safetyRating !== 'safe' && !allSwitchedOff) return verdict('unknown', true);

  return verdict('safe');
}
