import { normalizeName } from './normalize-name';
export function dosageForm(pack: string): string | null {
  const p = normalizeName(pack);
  if (/\b(tablets?|tabs?)\b/.test(p)) return 'tablet';
  if (/\b(capsules?|caps?)\b/.test(p)) return 'capsule';
  if (/\bsyrup\b/.test(p)) return 'syrup';
  if (/\bsuspension\b/.test(p)) return 'suspension';
  if (/\b(injection|injections|vial|ampoule)\b/.test(p)) return 'injection';
  return null;
}
export function parseComposition(raw: string, form: string | null) {
  const match = raw.trim().match(/^(.*?)\s*\(([^()]*)\)\s*$/);
  const name = match?.[1]?.trim() || null;
  const base = { ingredientName: name, strength_value: null as number|null,
    strength_unit: null as string|null, basis_value: null as number|null,
    basis_unit: null as string|null, parse_status: name ? 'partial' : 'unresolved' };
  if (!name || !match) return base;
  const s = normalizeName(match[2]);
  const m = s.match(/^(\d+(?:\.\d+)?)\s*(mg|mcg|µg|μg|ug|g|gm|iu|ml)(?:\s*\/\s*(\d+(?:\.\d+)?)?\s*(ml))?$/u);
  if (!m) return base;
  const amount = Number(m[1]);
  if (!Number.isFinite(amount) || amount <= 0) return base;
  const unit = ['µg','μg','ug'].includes(m[2]) ? 'mcg' : m[2] === 'gm' ? 'g' : m[2];
  if (m[4]) {
    const basis = Number(m[3] ?? 1);
    if (!(basis > 0) || !Number.isFinite(basis)) return base;
    return {...base, strength_value: amount, strength_unit: unit, basis_value: basis, basis_unit: 'ml', parse_status: 'parsed'};
  }
  if (['tablet','capsule'].includes(form ?? '') && unit !== 'ml')
    return {...base, strength_value: amount, strength_unit: unit, basis_value: 1, basis_unit: form, parse_status: 'parsed'};
  return {...base, strength_value: amount, strength_unit: unit};
}
