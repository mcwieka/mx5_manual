/**
 * Pair procedures across model-year sources, attach Claude enrichment (summaries + figure torque),
 * resolve cross-references and write the static content the app is built from.
 *
 * Inputs:  content/manuals.json, data/variants/**, data/cache/** (optional)
 * Outputs: content/systems.json, content/groups.json, content/procedure-index.json,
 *          content/procedures/<group>.json, content/torque.json
 */
import fs from "node:fs";
import path from "node:path";
import type {
  Manual,
  ManualGroup,
  Procedure,
  ProcedureVariant,
  SourceYears,
  SystemEntry,
  TorqueRow,
  TorqueSpec,
} from "../../lib/types";
import { SOURCE_YEARS } from "../../lib/types";
import { CONTENT, readJson, writeJson } from "./lib/paths";
import type { RawProcedure } from "./lib/segment";
import { comparableText } from "./lib/segment";
import { parseRange } from "./lib/torqueRegex";
import { loadEnrichment } from "./lib/enrichment";
import { variantsPath } from "./extract";
import { SYSTEMS } from "./taxonomy";
import { prettyTitle, slugify, titleKey } from "./lib/titles";

const DOCUMENT_ONLY = new Set(["owners-manual", "wiring"]);

function toVariant(m: Manual, r: RawProcedure): ProcedureVariant {
  const enr = loadEnrichment(r.hash);
  const torque: TorqueSpec[] = r.torque.map((t) => ({ ...t }));
  if (enr) {
    for (const t of enr.torque) {
      const range = parseRange(t.nm);
      if (!range) continue;
      const page = Math.min(r.pageEnd, Math.max(r.pageStart, r.pageStart + (t.excerptPage || 1) - 1));
      const same = torque.find((x) => x.nmMin === range[0] && x.nmMax === range[1] && x.source === "text" && !x.figure);
      if (same && t.source === "text") {
        // Claude names the fastener better than the regex context does.
        if (t.fastener) same.fastener = t.fastener;
        continue;
      }
      if (torque.some((x) => x.nmMin === range[0] && x.nmMax === range[1] && x.fastener === t.fastener)) continue;
      torque.push({
        fastener: t.fastener,
        nm: t.nm.replace(/\s+/g, ""),
        kgf: t.kgf ?? undefined,
        ftlbf: t.ftlbf ?? undefined,
        inlbf: t.inlbf ?? undefined,
        nmMin: range[0],
        nmMax: range[1],
        source: t.source,
        page,
        figure: t.figure ?? undefined,
      });
    }
  }
  return {
    manualId: m.id,
    sourceYears: m.sourceYears,
    title: prettyTitle(r.title),
    pageStart: r.pageStart,
    pageEnd: r.pageEnd,
    blocks: r.blocks,
    figures: r.figures,
    crossRefs: r.crossRefs.map((text) => ({ text })),
    torque,
    summary: enr?.summary,
    hash: r.hash,
  };
}

function main() {
  const manuals = readJson<Manual[]>(path.join(CONTENT, "manuals.json"));

  // ---- manual groups
  const groups = new Map<string, ManualGroup>();
  for (const m of manuals) {
    const g =
      groups.get(m.group) ??
      ({ slug: m.group, title: m.title, system: m.system, manuals: {}, procedures: [] } as ManualGroup);
    g.manuals[m.sourceYears] = m;
    if (m.sourceYears === "2006-2007") g.title = m.title;
    if (DOCUMENT_ONLY.has(m.group)) g.documentOnly = true;
    groups.set(m.group, g);
  }

  // ---- pair variants into procedures
  const procsByGroup = new Map<string, Procedure[]>();
  const usedSlugs = new Set<string>();
  // Keep published URLs stable: a slug stays with the group that owned it in the previous build.
  const indexFile = path.join(CONTENT, "procedure-index.json");
  const prevOwner: Record<string, string> = fs.existsSync(indexFile) ? readJson(indexFile) : {};
  const taken = (slug: string, group: string) => usedSlugs.has(slug) || (!!prevOwner[slug] && prevOwner[slug] !== group);
  for (const g of groups.values()) {
    const ordered: { key: string; variants: Partial<Record<SourceYears, ProcedureVariant>> }[] = [];
    for (const years of SOURCE_YEARS) {
      const m = g.manuals[years];
      if (!m || m.unavailable || !fs.existsSync(variantsPath(m))) continue;
      const raws = readJson<RawProcedure[]>(variantsPath(m));
      const seen = new Map<string, number>();
      let insertAt = 0;
      for (const r of raws) {
        const base = titleKey(r.title);
        const n = (seen.get(base) ?? 0) + 1;
        seen.set(base, n);
        const key = `${base}#${n}`;
        const existing = ordered.findIndex((o) => o.key === key);
        if (existing >= 0) {
          ordered[existing].variants[years] = toVariant(m, r);
          insertAt = existing + 1;
        } else {
          ordered.splice(insertAt, 0, { key, variants: { [years]: toVariant(m, r) } });
          insertAt++;
        }
      }
    }
    const procs: Procedure[] = ordered.map((o, i) => {
      const vs = Object.values(o.variants) as ProcedureVariant[];
      const title = vs[0].title;
      let slug = slugify(title) || `${g.slug}-${i + 1}`;
      if (taken(slug, g.slug)) slug = `${slug}-${g.slug}`.slice(0, 120);
      let k = 2;
      while (taken(slug, g.slug)) slug = `${slugify(title)}-${g.slug}-${k++}`;
      usedSlugs.add(slug);
      const status =
        vs.length === 1
          ? "single"
          : comparableText(vs[0].blocks) === comparableText(vs[1].blocks)
            ? "identical"
            : "differs";
      // Same characters in the same multiset = only layout/line-wrap noise from extraction
      // (table cells extract in different orders) or reworded figure captions.
      const noFigs = (v: ProcedureVariant) =>
        comparableText(v.blocks.filter((b) => b.kind !== "figure"))
          .replace(/\b(step|text|caution|warning|note|heading):/g, "")
          .replace(/[^A-Za-z0-9]/g, "")
          .split("")
          .sort()
          .join("");
      const diffKind =
        status === "differs" ? (noFigs(vs[0]) === noFigs(vs[1]) ? ("captions" as const) : ("text" as const)) : undefined;
      return { slug, title, group: g.slug, system: g.system, order: i, status, diffKind, variants: o.variants };
    });
    procsByGroup.set(g.slug, procs);
  }

  // ---- cross-reference resolution (prefer same group)
  const byKey = new Map<string, Procedure[]>();
  for (const procs of procsByGroup.values())
    for (const p of procs) {
      const key = titleKey(p.title);
      byKey.set(key, [...(byKey.get(key) ?? []), p]);
    }
  let refs = 0,
    resolved = 0;
  for (const procs of procsByGroup.values())
    for (const p of procs)
      for (const v of Object.values(p.variants) as ProcedureVariant[])
        for (const ref of v.crossRefs) {
          refs++;
          const hits = byKey.get(titleKey(ref.text)) ?? byKey.get(titleKey(ref.text.replace(/\s*\[[^\]]*\]$/, "")));
          const hit = hits?.find((h) => h.group === p.group) ?? hits?.[0];
          if (hit && hit.slug !== p.slug) {
            ref.slug = hit.slug;
            resolved++;
          } else if (hit) ref.slug = hit.slug;
          ref.text = prettyTitle(ref.text);
        }

  // ---- outputs
  fs.rmSync(path.join(CONTENT, "procedures"), { recursive: true, force: true });
  const index: Record<string, string> = {};
  const torqueRows: TorqueRow[] = [];
  for (const [slug, procs] of procsByGroup) {
    const g = groups.get(slug)!;
    g.procedures = procs.map((p) => {
      const vs = Object.values(p.variants) as ProcedureVariant[];
      return {
        slug: p.slug,
        title: p.title,
        status: p.status,
        diffKind: p.diffKind,
        years: vs.map((v) => v.sourceYears),
        summarized: vs.some((v) => v.summary) || undefined,
        torqueCount: Math.max(...vs.map((v) => v.torque.length)),
      };
    });
    for (const p of procs) {
      index[p.slug] = slug;
      // Torque rows: one per distinct spec; years merged when both variants carry it.
      const rows = new Map<string, TorqueRow>();
      for (const v of Object.values(p.variants) as ProcedureVariant[])
        for (const t of v.torque) {
          const k = `${t.fastener.toLowerCase()}|${t.nmMin}|${t.nmMax}`;
          const row = rows.get(k);
          if (row) {
            if (!row.sourceYears.includes(v.sourceYears)) row.sourceYears.push(v.sourceYears);
          } else
            rows.set(k, {
              ...t,
              procedureSlug: p.slug,
              procedureTitle: p.title,
              system: p.system,
              sourceYears: [v.sourceYears],
            });
        }
      torqueRows.push(...rows.values());
    }
    if (procs.length) writeJson(path.join(CONTENT, "procedures", `${slug}.json`), procs);
  }

  const groupList = [...groups.values()].sort((a, b) => a.title.localeCompare(b.title));
  const systems: SystemEntry[] = SYSTEMS.map((s) => ({
    ...s,
    groups: groupList.filter((g) => g.system === s.id).map((g) => g.slug),
  }));
  writeJson(path.join(CONTENT, "systems.json"), systems);
  writeJson(path.join(CONTENT, "groups.json"), groupList);
  writeJson(path.join(CONTENT, "procedure-index.json"), index);
  writeJson(path.join(CONTENT, "torque.json"), torqueRows);

  const all = [...procsByGroup.values()].flat();
  const count = (s: string) => all.filter((p) => p.status === s).length;
  console.log(`differs: text ${all.filter((p) => p.diffKind === "text").length}, captions/layout only ${all.filter((p) => p.diffKind === "captions").length}`);
  const summarized = all.filter((p) => Object.values(p.variants).some((v) => v?.summary)).length;
  console.log(
    `${groupList.length} manual groups, ${all.length} procedures ` +
      `(identical ${count("identical")}, differs ${count("differs")}, single ${count("single")}), ` +
      `${summarized} summarized, ${torqueRows.length} torque rows, cross-refs ${resolved}/${refs} resolved`,
  );
}

main();
