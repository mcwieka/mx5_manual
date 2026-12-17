import path from "node:path";
import fs from "node:fs";

export const ROOT = path.resolve(import.meta.dirname, "../../..");
export const DATA = path.join(ROOT, "data");
export const RAW = path.join(DATA, "raw");
export const CACHE = path.join(DATA, "cache");
export const CONTENT = path.join(ROOT, "content");

export function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}
export function writeJson(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 1) + "\n");
}
export function rawPdfPath(sourceYears: string, file: string) {
  return path.join(RAW, sourceYears, file);
}
