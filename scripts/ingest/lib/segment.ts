import crypto from "node:crypto";
import type { Block, Figure, TorqueSpec } from "../../../lib/types";
import type { Line } from "./pdfText";
import { HEADER_Y, isBoilerplate } from "./boilerplate";
import { findTorque } from "./torqueRegex";

export interface RawProcedure {
  title: string;
  pageStart: number;
  pageEnd: number;
  blocks: Block[];
  figures: Figure[];
  crossRefs: string[];
  torque: TorqueSpec[];
  hash: string;
}

/** Section headings in the Mitchell printouts are 15pt sans-serif. */
export const isHeading = (l: Line) => l.sans && l.size >= 14 && l.size <= 16;
/** "Oil Pump Sprocket Disassembly Note" style sub-headings: 10pt serif. */
const isSubheading = (l: Line) =>
  !l.sans &&
  (l.size === 10 || l.size === 12) &&
  l.text.length < 90 &&
  !/^\d/.test(l.text) &&
  /\bNOTES?$/i.test(l.text) &&
  (l.size === 10 || l.text === l.text.toUpperCase());

/**
 * Overhaul manuals put one 15pt heading over 100+ pages and mark the real sections
 * with 12pt ALL-CAPS serif lines ("CYLINDER HEAD (I) DISASSEMBLY").
 */
const isCapsHeading = (l: Line) =>
  !l.sans &&
  l.size === 12 &&
  !l.bullet &&
  /^(?:[A-Z]|\d(?:ST|ND|RD|TH)\b)[A-Z0-9 ,/&()\-'.\[\]]{4,90}$/.test(l.text) && // "1ST/2ND GEAR ..." too
  !/\.$/.test(l.text) &&
  /[A-Z]{3}/.test(l.text) &&
  !/(REFERENCE|THICKNESS|CHART|SPECIFICATION|IDENTIFICATION CODE|SERVICE WARNING)$/.test(l.text);

/** A caps line directly above a table header ("Thickness (mm {in})") is the table's caption, not a section. */
const TABLE_HEADER = /^(Thickness|Size|Mark|Identification|Part number)\b|\(mm\b|\{in\}/i;
function isTableCaption(lines: Line[], i: number) {
  const l = lines[i];
  for (let j = i + 1; j < lines.length && j < i + 4; j++) {
    const n = lines[j];
    if (n.page !== l.page || l.y - n.y > 20) return false;
    if (isBoilerplate(n.text)) continue;
    return TABLE_HEADER.test(n.text);
  }
  return false;
}

export interface SegmentOptions {
  capsHeadings?: boolean;
}

const PARA_GAP = 14.5; // max vertical gap (pt) between wrapped lines of one paragraph

export function normalizeTitle(t: string) {
  return t
    .replace(/\s+/g, " ")
    .replace(/\s+([\],)])/g, "$1")
    .replace(/([\[(])\s+/g, "$1")
    .replace(/(\S)\[/g, "$1 [")
    .trim();
}

/** Text used to detect whether two year variants say the same thing. */
export function comparableText(blocks: Block[]) {
  return blocks
    .map((b) => `${b.kind}:${b.text}`)
    .join("\n")
    .replace(/\b20(0[5-9])\b/g, "YEAR")
    .replace(/\s+/g, " ")
    .trim();
}

export function hashText(s: string) {
  return crypto.createHash("sha1").update(s).digest("hex").slice(0, 16);
}

export function extractCrossRefs(text: string) {
  const refs: string[] = [];
  for (const m of text.matchAll(/\(See\s+([^()]+?(?:\([^()]*\)[^()]*?)*)\s*\.\s*\)/g)) {
    const t = normalizeTitle(m[1]);
    if (t.length > 3 && !/^Fig\./i.test(t)) refs.push(t);
  }
  return refs;
}

export function segment(lines: Line[], opts: SegmentOptions = {}): RawProcedure[] {
  const procs: (Omit<RawProcedure, "hash" | "crossRefs" | "torque"> & { lastY: number })[] = [];
  let cur: (typeof procs)[number] | null = null;
  let prevHeading: Line | null = null;
  let last: (Block & { y: number }) | null = null;

  const push = (b: Block, y: number) => {
    const blk = { ...b, y };
    cur!.blocks.push(blk);
    last = blk;
    cur!.pageEnd = Math.max(cur!.pageEnd, b.page);
  };

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.y >= HEADER_Y || isBoilerplate(l.text)) continue;

    if (isHeading(l) || (opts.capsHeadings && isCapsHeading(l) && !isTableCaption(lines, i))) {
      if (cur && prevHeading && prevHeading.page === l.page && prevHeading.y - l.y < 25 && cur.blocks.length === 0) {
        cur.title = normalizeTitle(`${cur.title} ${l.text}`);
      } else {
        cur = { title: normalizeTitle(l.text), pageStart: l.page, pageEnd: l.page, blocks: [], figures: [], lastY: l.y };
        procs.push(cur);
        last = null;
      }
      prevHeading = l;
      continue;
    }
    prevHeading = null;
    if (!cur) continue; // document title preamble on page 1

    const text = l.text;
    const fig = text.match(/^(Fig\.\s*\d+)\s*:\s*(.*)$/);
    const callout = text.match(/^(CAUTION|WARNING|NOTE)\s*:\s*(.*)$/);
    const step = !l.sans && l.size === 12 ? text.match(/^(\d{1,2})\.\s*(.*)$/) : null;

    if (fig) {
      const f = { label: fig[1].replace(/\s+/, " "), caption: fig[2].trim(), page: l.page };
      cur.figures.push(f);
      push({ kind: "figure", text: `${f.label}: ${f.caption}`, page: l.page }, l.y);
    } else if (callout) {
      push({ kind: callout[1].toLowerCase() as Block["kind"], text: callout[2], page: l.page }, l.y);
    } else if (step) {
      push({ kind: "step", n: parseInt(step[1], 10), text: step[2], page: l.page }, l.y);
    } else if (isSubheading(l)) {
      push({ kind: "heading", text, page: l.page }, l.y);
    } else if (l.bullet && l.sans && last && ["caution", "warning", "note"].includes((last as Block).kind)) {
      // bullets inside a CAUTION/WARNING/NOTE box (callouts are set in sans)
      const lb = last as Block & { y: number };
      lb.text = lb.text ? `${lb.text}\n• ${text}` : `• ${text}`;
      lb.y = l.y;
    } else if (l.bullet) {
      push({ kind: "text", text: `• ${text}`, page: l.page }, l.y);
    } else {
      const lb = last as (Block & { y: number }) | null;
      const samePageWrap = lb && lb.page === l.page && lb.y - l.y > 0 && lb.y - l.y <= PARA_GAP;
      const nextPageWrap = lb && lb.page === l.page - 1 && /^[a-z(]/.test(text) && lb.kind !== "figure";
      if (lb && lb.kind !== "figure" && lb.kind !== "heading" && (samePageWrap || nextPageWrap)) {
        lb.text = lb.text ? `${lb.text} ${text}` : text;
        lb.y = l.y;
        lb.page = lb.page; // keep starting page
        cur.pageEnd = Math.max(cur.pageEnd, l.page);
      } else {
        push({ kind: "text", text, page: l.page }, l.y);
      }
    }
    // Callout label rows ("CAUTION:") may carry no text; the wrap logic above fills them.
    if (last) (last as Block & { y: number }).y = l.y;
  }

  return procs
    .map(({ lastY: _lastY, ...p }) => {
      const blocks: Block[] = p.blocks.map(({ y: _y, ...b }: Block & { y?: number }) => ({ ...b, text: b.text.trim() }));
      const crossRefs = [...new Set(blocks.flatMap((b) => extractCrossRefs(b.text)))];
      let sub = "";
      const torque: TorqueSpec[] = [];
      for (const b of blocks) {
        if (b.kind === "heading") sub = b.text.replace(/\s*Notes?$/i, "");
        torque.push(...findTorque(b.text, b.page, sub || p.title));
      }
      return { ...p, blocks, crossRefs, torque, hash: hashText(p.title + "\n" + comparableText(blocks)) };
    })
    .filter((p) => p.blocks.length > 0 || p.figures.length > 0);
}
