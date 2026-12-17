import type { TorqueSpec } from "../../../lib/types";

const NUM = String.raw`\d+(?:\.\d+)?`;
// "69-75 N.m {7.1-7.6 kgf.m, 50.9-55.3 ft.lbf}"  |  "10 N·m {102 kgf.cm, 89 in.lbf}"
const TORQUE_RE = new RegExp(
  String.raw`(${NUM})(?:\s*-\s*(${NUM}))?\s*N\s?[.·]\s?m\b\s*(?:[{(]([^{}()]{0,80})[})]?)?`,
  "g",
);

export function parseRange(s: string): [number, number] | null {
  const m = s.match(new RegExp(String.raw`(${NUM})(?:\s*-\s*(${NUM}))?`));
  if (!m) return null;
  const a = parseFloat(m[1]);
  const b = m[2] ? parseFloat(m[2]) : a;
  return [Math.min(a, b), Math.max(a, b)];
}

function unit(inner: string, re: RegExp) {
  const m = inner.match(re);
  return m ? m[0].replace(/\s+/g, " ").trim() : undefined;
}

/** Best-effort description of what is tightened, from the sentence preceding the value. */
export function fastenerContext(text: string, index: number) {
  let before = text.slice(0, index);
  before = before.replace(/\(See [^)]*\)/g, "");
  const sentence = before.split(/(?<=[.:;])\s+(?=[A-Z0-9])/).pop() ?? before;
  return sentence
    .replace(/^\d+\.\s*/, "")
    .replace(/\s*(to|:)\s*$/i, "")
    .replace(/^(Tighten(ing)?( torque)?|Torque)\s*/i, "")
    .trim()
    .slice(0, 140);
}

export function findTorque(text: string, page: number, fallbackFastener = ""): TorqueSpec[] {
  const out: TorqueSpec[] = [];
  for (const m of text.matchAll(TORQUE_RE)) {
    const a = parseFloat(m[1]);
    const b = m[2] ? parseFloat(m[2]) : a;
    if (!(a > 0) || a > 2000) continue;
    const inner = m[3] ?? "";
    const ctx = fastenerContext(text, m.index ?? 0);
    out.push({
      fastener: ctx.length >= 4 ? ctx : fallbackFastener,
      nm: m[2] ? `${m[1]}-${m[2]}` : m[1],
      kgf: unit(inner, new RegExp(String.raw`${NUM}(?:\s*-\s*${NUM})?\s*kgf\s?[.·]\s?c?m`)),
      ftlbf: unit(inner, new RegExp(String.raw`${NUM}(?:\s*-\s*${NUM})?\s*ft\s?[.·]\s?lbf`)),
      inlbf: unit(inner, new RegExp(String.raw`${NUM}(?:\s*-\s*${NUM})?\s*in\s?[.·]\s?lbf`)),
      nmMin: Math.min(a, b),
      nmMax: Math.max(a, b),
      source: "text",
      page,
    });
  }
  return out;
}
