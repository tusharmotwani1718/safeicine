import { RAW, OUT, readCsv, writeCsv, ingredientColumns, type Ingredient } from './utils/csv';
import { normalizeName } from './utils/normalize-name';
type Row = { DDInterID_A: string; Drug_A: string; DDInterID_B: string; Drug_B: string; Level: string };
const drugs = new Map<string, string>();
const pairs = new Map<string, {a: string; b: string; severity: string}>();
let rawCount = 0;
for (const code of ['A','B','D','H','L','P','R','V']) {
  for (const row of await readCsv<Row>(`${RAW}/ddinter/code_${code}.csv`)) {
    rawCount++;
    for (const [id, name] of [[row.DDInterID_A,row.Drug_A],[row.DDInterID_B,row.Drug_B]]) {
      if (!id || !name?.trim()) throw Error('Missing DDInter identity');
      if (drugs.has(id) && normalizeName(drugs.get(id)!) !== normalizeName(name)) throw Error(`Conflicting name: ${id}`);
      drugs.set(id, name.trim());
    }
    const [a,b] = [row.DDInterID_A,row.DDInterID_B].sort();
    const severity = normalizeName(row.Level);
    if (a === b || !['major','moderate','minor','unknown'].includes(severity)) throw Error('Invalid interaction');
    const key = `${a}:${b}`;
    if (pairs.has(key) && pairs.get(key)!.severity !== severity) throw Error(`Conflicting severity: ${key}`);
    pairs.set(key,{a,b,severity});
  }
}
const ingredients: Ingredient[] = [...drugs.keys()].sort().map((id,i)=>({id:i+1,name:drugs.get(id)!,normalized_name:normalizeName(drugs.get(id)!),ddinter_id:id}));
if (new Set(ingredients.map(x=>x.normalized_name)).size !== ingredients.length) throw Error('Different DDInter IDs share a normalized name; review manually');
const ids = new Map(ingredients.map(x=>[x.ddinter_id!,x.id]));
const interactions = [...pairs.values()].map(p=>({ingredient_a_id:Math.min(ids.get(p.a)!,ids.get(p.b)!),ingredient_b_id:Math.max(ids.get(p.a)!,ids.get(p.b)!),severity:p.severity}));
await writeCsv(`${OUT}/ddinter_ingredients.csv`,ingredients,ingredientColumns);
await writeCsv(`${OUT}/drug_interactions.csv`,interactions,['ingredient_a_id','ingredient_b_id','severity']);
console.log({rawCount,uniqueDrugs:ingredients.length,uniquePairs:interactions.length});
