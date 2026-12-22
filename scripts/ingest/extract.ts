/**
 * Extract text from every downloaded PDF and segment it into procedures.
 * Writes data/variants/<years>/<stem>.json and updates page counts in content/manuals.json.
 */
import fs from "node:fs";
import path from "node:path";
import type { Manual } from "../../lib/types";
import { CONTENT, DATA, rawPdfPath, readJson, writeJson } from "./lib/paths";
import { extractLines } from "./lib/pdfText";
import { segment, type RawProcedure } from "./lib/segment";

/** Documents that are not Mitchell procedure printouts: shown as PDFs only. */
const DOCUMENT_ONLY = new Set(["owners-manual", "wiring"]);
/** Overhaul manuals: sections are 12pt ALL-CAPS lines rather than 15pt headings. */
const CAPS_HEADINGS = new Set([
  "engine-overhaul",
  "automatic-transmission-overhaul",
  "manual-transmission-5-speed-overhaul",
  "manual-transmission-6-speed-overhaul",
]);

export function variantsPath(m: Manual) {
  return path.join(DATA, "variants", m.sourceYears, m.file.replace(/\.pdf$/, ".json"));
}

async function main() {
  const manualsFile = path.join(CONTENT, "manuals.json");
  const manuals = readJson<Manual[]>(manualsFile);
  let total = 0;
  for (const m of manuals) {
    if (m.unavailable) continue;
    const { pages, lines } = await extractLines(rawPdfPath(m.sourceYears, m.file));
    m.pages = pages;
    const procs: RawProcedure[] = DOCUMENT_ONLY.has(m.group) ? [] : segment(lines, { capsHeadings: CAPS_HEADINGS.has(m.group) });
    total += procs.length;
    writeJson(variantsPath(m), procs);
    console.log(`${m.id.padEnd(55)} ${String(pages).padStart(4)}p ${String(procs.length).padStart(4)} procedures`);
  }
  writeJson(manualsFile, manuals);
  console.log(`total procedures: ${total}`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(import.meta.filename)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
