import fs from "node:fs";
import path from "node:path";
import type { ProcedureSummary } from "../../../lib/types";
import { CACHE } from "./paths";

/** What the Claude pass returns for one procedure variant (pages are 1-based within the excerpt). */
export interface EnrichmentTorque {
  fastener: string;
  nm: string;
  kgf?: string | null;
  ftlbf?: string | null;
  inlbf?: string | null;
  source: "text" | "figure";
  excerptPage: number;
  figure?: string | null;
}
export interface Enrichment {
  summary: ProcedureSummary;
  torque: EnrichmentTorque[];
  model: string;
}

export const enrichmentPath = (hash: string) => path.join(CACHE, `${hash}.json`);

export function loadEnrichment(hash: string): Enrichment | null {
  const f = enrichmentPath(hash);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as Enrichment) : null;
}
