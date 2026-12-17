/**
 * Sanity report over the generated content. Exits non-zero only on hard errors
 * (broken references between content files); everything else is a warning list to review.
 */
import fs from "node:fs";
import path from "node:path";
import type { ManualGroup, Procedure, ProcedureVariant, TorqueRow } from "../../lib/types";
import { CONTENT, readJson } from "./lib/paths";

const groups = readJson<ManualGroup[]>(path.join(CONTENT, "groups.json"));
const index = readJson<Record<string, string>>(path.join(CONTENT, "procedure-index.json"));
const torque = readJson<TorqueRow[]>(path.join(CONTENT, "torque.json"));
const errors: string[] = [];
const warn = new Map<string, string[]>();
const w = (k: string, msg: string) => warn.set(k, [...(warn.get(k) ?? []), msg]);

let procs = 0,
  summarized = 0,
  figureTorque = 0;
for (const g of groups) {
  const f = path.join(CONTENT, "procedures", `${g.slug}.json`);
  if (!fs.existsSync(f)) {
    if (g.procedures.length) errors.push(`missing procedures file for ${g.slug}`);
    continue;
  }
  for (const p of readJson<Procedure[]>(f)) {
    procs++;
    if (index[p.slug] !== g.slug) errors.push(`index mismatch for ${p.slug}`);
    for (const v of Object.values(p.variants) as ProcedureVariant[]) {
      const tag = `${p.slug} (${v.sourceYears})`;
      if (v.pageEnd < v.pageStart) errors.push(`bad page range ${tag}`);
      if (!v.blocks.length) w("no text blocks (figure-only sections)", tag);
      if (v.summary) summarized++;
      else if (!g.documentOnly && g.slug !== "electrical-component-locations") w("no generated summary", tag);
      if (v.summary && /removal|installation|replacement|disassembly|assembly/i.test(p.title) && !v.summary.steps.length)
        w("summary has no steps for a work procedure", tag);
      for (const t of v.torque) {
        if (t.source === "figure") figureTorque++;
        if (!t.fastener) w("torque spec without fastener name", `${tag} ${t.nm} N·m p${t.page}`);
        if (t.nmMax > 400) w("torque above 400 N·m (check)", `${tag} ${t.nm} N·m ${t.fastener}`);
        if (t.page < v.pageStart || t.page > v.pageEnd) errors.push(`torque page outside range ${tag}`);
      }
      for (const r of v.crossRefs) if (r.slug && !index[r.slug]) errors.push(`dangling cross-ref ${tag} -> ${r.slug}`);
    }
  }
}
for (const t of torque) if (!index[t.procedureSlug]) errors.push(`torque row for unknown procedure ${t.procedureSlug}`);

console.log(`${procs} procedures, ${summarized} summarized variants, ${torque.length} torque rows (${figureTorque} variant specs from figures)`);
for (const [k, list] of warn) {
  console.log(`\n⚠ ${k}: ${list.length}`);
  for (const x of list.slice(0, 8)) console.log(`   ${x}`);
  if (list.length > 8) console.log(`   … ${list.length - 8} more`);
}
if (errors.length) {
  console.error(`\n✗ ${errors.length} errors`);
  for (const e of errors.slice(0, 30)) console.error(`   ${e}`);
  process.exit(1);
}
console.log("\n✓ no structural errors");
