import { parse } from "csv-parse/sync";

const content = await Bun.file(
  "../datasets/kaggle_medicines.csv"
).text();

const records = parse(content, {
  columns: true,
  skip_empty_lines: true,
  bom: true,
});

console.log("Total rows:", records.length);
console.log("Columns:", Object.keys(records[0]));
console.log("Sample records:", records.slice(0, 5));