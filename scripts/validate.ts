import { OUT, readCsv } from './utils/csv';
type Row = Record<string,string>;
const i=await readCsv<Row>(`${OUT}/ingredients.csv`), m=await readCsv<Row>(`${OUT}/medicines.csv`), c=await readCsv<Row>(`${OUT}/medicine_ingredients.csv`), d=await readCsv<Row>(`${OUT}/drug_interactions.csv`);
const ii=new Set(i.map(x=>x.id)), mi=new Set(m.map(x=>x.id));
function assert(ok: boolean, msg:string) { if(!ok) throw Error(msg); }
assert(ii.size===i.length && mi.size===m.length,'Duplicate ID');
assert(new Set(i.map(x=>x.normalized_name)).size===i.length,'Duplicate ingredient name');
assert(new Set(c.map(x=>`${x.medicine_id}:${x.composition_position}`)).size===c.length,'Duplicate composition');
assert(new Set(d.map(x=>`${x.ingredient_a_id}:${x.ingredient_b_id}`)).size===d.length,'Duplicate pair');
for(const x of c) assert(mi.has(x.medicine_id)&&(!x.ingredient_id||ii.has(x.ingredient_id)),'Broken composition FK');
for(const x of d) assert(ii.has(x.ingredient_a_id)&&ii.has(x.ingredient_b_id)&&Number(x.ingredient_a_id)<Number(x.ingredient_b_id),'Invalid pair');
assert(m.length===253973 && c.length===366144 && d.length===160235,'Unexpected counts for supplied snapshot');
console.log('Validation passed', {ingredients:i.length,medicines:m.length,compositions:c.length,interactions:d.length});
