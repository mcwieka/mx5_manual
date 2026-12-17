import fs from "node:fs";
import { getDocumentProxy } from "unpdf";

export interface Line {
  page: number; // 1-indexed
  y: number;
  x: number;
  text: string;
  /** dominant glyph height on the line */
  size: number;
  sans: boolean;
  /** line starts with a bullet glyph (stripped from text) */
  bullet?: boolean;
}

/** Extract text lines (top to bottom) for every page of a PDF. */
export async function extractLines(file: string): Promise<{ pages: number; lines: Line[] }> {
  const pdf = await getDocumentProxy(new Uint8Array(fs.readFileSync(file)));
  const out: Line[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const styles = tc.styles as Record<string, { fontFamily?: string }>;
    const rows: { y: number; parts: { y: number; x: number; s: string; h: number; sans: boolean }[] }[] = [];
    for (const it of tc.items) {
      if (!("str" in it) || it.str === "") continue;
      const y = it.transform[5];
      let row = rows.find((r) => Math.abs(r.y - y) <= 4);
      if (!row) rows.push((row = { y, parts: [] }));
      row.parts.push({
        y,
        x: it.transform[4],
        s: it.str,
        h: it.height,
        sans: (styles[it.fontName]?.fontFamily ?? "").startsWith("sans"),
      });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) {
      r.parts.sort((a, b) => a.x - b.x);
      // Mitchell uses a small (≈7pt) symbol-font glyph as a bullet
      let bullet = false;
      const first = r.parts.find((q) => q.s.trim());
      if (first && first.h < 9 && first.s.trim().length === 1 && r.parts.length > 1) {
        bullet = true;
        first.s = "";
      }
      const text = r.parts
        .map((q) => q.s)
        .join("")
        .replace(/[\uE000-\uF8FF]/g, "• ") // symbol-font bullets land in the private-use area
        .replace(/\s+/g, " ")
        .trim();
      if (!text) continue;
      // dominant size = size of the longest non-blank run
      const main = r.parts.filter((q) => q.s.trim()).sort((a, b) => b.s.length - a.s.length)[0];
      out.push({
        page: p,
        // y of the dominant run: a "CAUTION:" label sits a few points above its text
        y: Math.round(main ? main.y : r.y),
        x: Math.round(r.parts[0].x),
        text,
        size: Math.round(main?.h ?? 0),
        sans: main?.sans ?? false,
        ...(bullet ? { bullet } : {}),
      });
    }
    page.cleanup();
  }
  const pages = pdf.numPages;
  await pdf.cleanup?.();
  return { pages, lines: out };
}
