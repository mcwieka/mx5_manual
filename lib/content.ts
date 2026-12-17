import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { ManualGroup, Procedure, SystemEntry, TorqueRow } from "./types";

const DIR = path.join(process.cwd(), "content");
const read = <T,>(f: string): T => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) as T;

let systems: SystemEntry[] | undefined;
let groups: ManualGroup[] | undefined;
let index: Record<string, string> | undefined;
const procCache = new Map<string, Procedure[]>();

export function getSystems() {
  return (systems ??= read<SystemEntry[]>("systems.json"));
}
export function getSystem(id: string) {
  return getSystems().find((s) => s.id === id);
}
export function getGroups() {
  return (groups ??= read<ManualGroup[]>("groups.json"));
}
export function getGroup(slug: string) {
  return getGroups().find((g) => g.slug === slug);
}
export function getGroupProcedures(slug: string): Procedure[] {
  if (!procCache.has(slug)) {
    const f = path.join(DIR, "procedures", `${slug}.json`);
    procCache.set(slug, fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as Procedure[]) : []);
  }
  return procCache.get(slug)!;
}
export function getProcedureIndex() {
  return (index ??= read<Record<string, string>>("procedure-index.json"));
}
export function getProcedure(slug: string) {
  const group = getProcedureIndex()[slug];
  if (!group) return undefined;
  const procs = getGroupProcedures(group);
  const i = procs.findIndex((p) => p.slug === slug);
  if (i < 0) return undefined;
  return { procedure: procs[i], prev: procs[i - 1], next: procs[i + 1], group: getGroup(group)! };
}
export function getTorque() {
  return read<TorqueRow[]>("torque.json");
}

/** Lightweight nav data for client components. */
export function getNav() {
  const gs = getGroups();
  return getSystems().map((s) => ({
    id: s.id,
    name: s.name,
    groups: s.groups.map((slug) => {
      const g = gs.find((x) => x.slug === slug)!;
      return { slug, title: g.title, years: Object.keys(g.manuals) };
    }),
  }));
}
export type Nav = ReturnType<typeof getNav>;
