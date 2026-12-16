import { RAW, OUT, readCsv, writeCsv, ingredientColumns, type Ingredient } from './utils/csv';
import { normalizeName } from './utils/normalize-name';
import { dosageForm, parseComposition } from './utils/parse-composition';
import { aliases } from './utils/ingredient-aliases';
type Row = { id:string; name:string; manufacturer_name:string; pack_size_label:string; Is_discontinued:string; short_composition1:string; short_composition2:string };
const seed = await readCsv<{id:string;name:string;normalized_name:string;ddinter_id:string}>(`${OUT}/ddinter_ingredients.csv`);
const ingredients: Ingredient[] = seed.map(x=>({...x,id:Number(x.id),ddinter_id:x.ddinter_id || null}));
const map = new Map(ingredients.map(x=>[x.normalized_name,x]));
const useAliases = process.argv.includes('--verified-aliases');
let nextId = Math.max(0,...ingredients.map(x=>x.id))+1;
const medicines: object[] = [], compositions: object[] = [];
const unmatched = new Map<string,number>();
const status: Record<string,number> = {};
const ids = new Set<number>();
let matchedOccurrences = 0;
for (const row of await readCsv<Row>(`${RAW}/kaggle_medicines.csv`)) {
  const id = Number(row.id);
  if (!Number.isSafeInteger(id) || id<=0 || ids.has(id) || !row.name.trim()) throw Error(`Invalid product ${row.id}`);
  ids.add(id);
  if (!['TRUE','FALSE'].includes(row.Is_discontinued)) throw Error(`Invalid discontinued flag ${id}`);
  const form = dosageForm(row.pack_size_label);
  medicines.push({id,name:row.name.trim(),normalized_name:normalizeName(row.name),manufacturer:row.manufacturer_name.trim(),pack_size_label:row.pack_size_label.trim(),dosage_form:form,is_discontinued:row.Is_discontinued==='TRUE'?'true':'false'});
  for (const [index,raw] of [row.short_composition1,row.short_composition2].entries()) {
    if (!raw.trim()) continue;
    const {ingredientName,...parsed} = parseComposition(raw,form);
    let ingredient: Ingredient | undefined;
    if (ingredientName) {
      const normalized = normalizeName(ingredientName);
      const canonical = useAliases && aliases[normalized] && map.has(aliases[normalized]) ? aliases[normalized] : normalized;
      ingredient = map.get(canonical);
      if (!ingredient) {
        ingredient = {id:nextId++,name:ingredientName,normalized_name:canonical,ddinter_id:null};
        map.set(canonical,ingredient); ingredients.push(ingredient);
      }
      if (ingredient.ddinter_id) matchedOccurrences++;
      else unmatched.set(normalized,(unmatched.get(normalized)??0)+1);
    }
    status[parsed.parse_status]=(status[parsed.parse_status]??0)+1;
    compositions.push({medicine_id:id,ingredient_id:ingredient?.id??null,composition_position:index+1,raw_composition:raw,...parsed});
  }
}
await writeCsv(`${OUT}/ingredients.csv`,ingredients,ingredientColumns);
await writeCsv(`${OUT}/medicines.csv`,medicines,['id','name','normalized_name','manufacturer','pack_size_label','dosage_form','is_discontinued']);
await writeCsv(`${OUT}/medicine_ingredients.csv`,compositions,['medicine_id','ingredient_id','composition_position','raw_composition','strength_value','strength_unit','basis_value','basis_unit','parse_status']);
await writeCsv(`${OUT}/unmatched_ingredients.csv`,[...unmatched].sort((a,b)=>b[1]-a[1]).map(([name,count])=>({name,count})),['name','count']);
console.log({medicines:medicines.length,compositions:compositions.length,ingredients:ingredients.length,matchedOccurrences,status,useAliases});
