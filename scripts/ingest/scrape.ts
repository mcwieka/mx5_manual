/**
 * Scrape both mellens.net source indexes, download every PDF into data/raw/<years>/,
 * and write content/manuals.json (taxonomy applied).
 */
import fs from "node:fs";
import path from "node:path";
import type { Manual, SourceYears } from "../../lib/types";
import { CONTENT, rawPdfPath, writeJson, readJson } from "./lib/paths";
import { classify } from "./taxonomy";

const SOURCES: Record<SourceYears, string> = {
  "2006-2007": "https://mellens.net/mazda/Mazda-Miata-2006-2007/",
  "2008-2009": "https://mellens.net/mazda/Mazda-Miata-2008-2009/",
};

function titleCase(s: string) {
  return s
    .replace(/\bAbs\b/g, "ABS")
    .replace(/\bDsc\b/g, "DSC")
    .replace(/\bHvac\b/g, "HVAC")
    .replace(/\bSpd\b/g, "Speed");
}

async function download(url: string, dest: string): Promise<number | null> {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return fs.statSync(dest).size;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.subarray(0, 5).toString() !== "%PDF-") return null; // dead link (site serves an HTML page)
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buf);
  return buf.length;
}

async function main() {
  const manualsFile = path.join(CONTENT, "manuals.json");
  const previous = fs.existsSync(manualsFile) ? readJson<Manual[]>(manualsFile) : [];
  const prevById = new Map(previous.map((m) => [m.id, m]));
  const manuals: Manual[] = [];

  for (const [years, base] of Object.entries(SOURCES) as [SourceYears, string][]) {
    const html = await (await fetch(base)).text();
    const re = /<a href='([^']+\.pdf)'>([^<]+)<\/a>/g;
    let m: RegExpExecArray | null;
    const jobs: Promise<void>[] = [];
    while ((m = re.exec(html))) {
      const file = m[1];
      const rawTitle = m[2].trim();
      const stem = file.replace(/\.pdf$/, "");
      const sourceUrl = new URL(file, base).toString();
      const covered = rawTitle.match(/^(\d{4})[-_ ](\d{4})\b/);
      const { system, group, title } = classify(years, stem, titleCase(rawTitle));
      const manual: Manual = {
        ...prevById.get(`${years}/${stem}`),
        id: `${years}/${stem}`,
        sourceYears: years,
        title,
        file,
        sourceUrl,
        group,
        system,
      };
      if (covered) manual.coveredYears = `${covered[1]}-${covered[2]}`;
      manuals.push(manual);
      jobs.push(
        download(sourceUrl, rawPdfPath(years, file)).then((bytes) => {
          if (bytes == null) {
            manual.unavailable = true;
            console.warn(`\n  dead link: ${sourceUrl}`);
          } else {
            manual.bytes = bytes;
            delete manual.unavailable;
            process.stdout.write(".");
          }
        }),
      );
    }
    await Promise.all(jobs);
  }
  console.log(`\n${manuals.length} manuals`);
  writeJson(manualsFile, manuals);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
