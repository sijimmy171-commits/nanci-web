import type { CatalogSeries, CatalogSpec } from './catalog';

export function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/[\s\-_/–—]+/g, '');
}

// Keep decimal points in reference numbers. Strip designation labels only
// when followed by a code, so a query for the standard itself still works.
export function normalizeCode(value: string) {
  return normalize(value).replace(/^(?:iec(?=[uc]\d)|ansi(?=52\d|tr\d)|(?:ref(?:erence)?|cat)\.?(?:no\.?)?(?=\d|u\d))/, '');
}

// The overview sends just this compact text alongside each code list.
// The model list builds the same text locally from its displayed records.
export function catalogTerms(profile: CatalogSeries, spec: CatalogSpec) {
  const fields = [profile.name, profile.standard, ...spec.facts];
  const glass = spec.glass;
  if (glass) fields.push(glass.load + ' kN', glass.creepage + ' mm', glass.diameter + ' mm', glass.spacing + ' mm');
  if (spec.modelDescriptions) fields.push(...Object.values(spec.modelDescriptions));
  return fields.map(normalize).join('\n');
}
