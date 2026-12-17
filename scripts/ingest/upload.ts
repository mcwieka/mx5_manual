/**
 * Mirror every source PDF into Vercel Blob (public, stable pathnames) and record blobUrl
 * in content/manuals.json. Already-uploaded files are skipped.
 * Needs BLOB_READ_WRITE_TOKEN (run `vercel env pull .env.local`).
 */
import fs from "node:fs";
import path from "node:path";
import { head, put } from "@vercel/blob";
import type { Manual } from "../../lib/types";
import { CONTENT, rawPdfPath, readJson, writeJson } from "./lib/paths";

async function main() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error("BLOB_READ_WRITE_TOKEN is not set");
  const file = path.join(CONTENT, "manuals.json");
  const manuals = readJson<Manual[]>(file);
  for (const m of manuals) {
    if (m.unavailable) continue;
    const pathname = `manuals/${m.sourceYears}/${m.file}`;
    const existing = await head(pathname).catch(() => null);
    if (existing && existing.size === m.bytes) {
      m.blobUrl = existing.url;
      continue;
    }
    const blob = await put(pathname, fs.readFileSync(rawPdfPath(m.sourceYears, m.file)), {
      access: "public",
      contentType: "application/pdf",
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 60 * 60 * 24 * 30,
      multipart: (m.bytes ?? 0) > 5 * 1024 * 1024,
    });
    m.blobUrl = blob.url;
    console.log(`↑ ${pathname}`);
  }
  writeJson(file, manuals);
  console.log("done");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
