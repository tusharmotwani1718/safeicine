import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
export const RAW = 'datasets/raw';
export const OUT = 'datasets/normalized';
export async function readCsv<T>(path: string): Promise<T[]> {
  return parse(await readFile(path, 'utf8'), { columns: true, bom: true, skip_empty_lines: true });
}
export async function writeCsv(path: string, rows: object[], columns: string[]) {
  await mkdir(OUT, { recursive: true });
  await writeFile(path, stringify(rows, { header: true, columns }));
}
export type Ingredient = { id: number; name: string; normalized_name: string; ddinter_id: string | null };
export const ingredientColumns = ['id','name','normalized_name','ddinter_id'];
