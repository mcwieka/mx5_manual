import { describe, expect, it } from "vitest";
import { isBoilerplate } from "./lib/boilerplate";
import { findTorque, parseRange } from "./lib/torqueRegex";
import { extractCrossRefs, segment } from "./lib/segment";
import type { Line } from "./lib/pdfText";
import { prettyTitle, slugify, titleKey } from "./lib/titles";

const L = (page: number, y: number, text: string, o: Partial<Line> = {}): Line => ({
  page,
  y,
  x: 72,
  text,
  size: 12,
  sans: false,
  ...o,
});
const H = (page: number, y: number, text: string) => L(page, y, text, { size: 15, sans: true });

describe("boilerplate", () => {
  it("drops Mitchell footer and credit lines", () => {
    expect(isBoilerplate("Courtesy of MAZDA MOTORS CORP.")).toBe(true);
    expect(isBoilerplate("Thursday, July 09, 2009 1:49:57 PM Page 6 © 2005 Mitchell Repair Information Company, LLC.")).toBe(true);
    expect(isBoilerplate("1. Remove the front suspension tower bar.")).toBe(false);
  });
});

describe("torque regex", () => {
  it("parses N·m ranges with kgf and ft·lbf", () => {
    const [t] = findTorque("2. Tighten to 14.0-17.0 N.m {1.5-1.7 kgf.m, 10.4-12.5 ft.lbf}.", 57, "Camshaft installation");
    expect(t).toMatchObject({ nm: "14.0-17.0", nmMin: 14, nmMax: 17, kgf: "1.5-1.7 kgf.m", ftlbf: "10.4-12.5 ft.lbf", page: 57 });
    expect(t.fastener).toBe("Camshaft installation"); // "Tighten to" carries no name -> fallback
  });
  it("parses in·lbf values and single numbers", () => {
    const [t] = findTorque("Tighten the bolts 10 N.m {102 kgf.cm, 89 in.lbf}", 3);
    expect(t).toMatchObject({ nm: "10", nmMin: 10, nmMax: 10, inlbf: "89 in.lbf" });
    expect(t.fastener).toMatch(/bolts/);
  });
  it("tolerates a closing paren instead of a brace", () => {
    const [t] = findTorque("3. Tighten 44-46 N.m {4.5-4.6 kgf.m, 32.5-33.9 ft.lbf) then", 1);
    expect(t.ftlbf).toBe("32.5-33.9 ft.lbf");
  });
  it("ignores force values in N", () => {
    expect(findTorque("Standard: 15.0-20.4 N {1.53-2.08 kgf, 3.38-4.58 lbf}", 1)).toHaveLength(0);
  });
  it("parseRange", () => {
    expect(parseRange("69-75")).toEqual([69, 75]);
    expect(parseRange("8.0")).toEqual([8, 8]);
  });
});

describe("segment", () => {
  const lines: Line[] = [
    L(1, 698, "2007 SUSPENSION", { sans: true }),
    H(1, 640, "FRONT SUSPENSION LOCATION INDEX"),
    L(1, 263, "Fig. 1: Identifying Location Of Front Suspension Components"),
    L(1, 249, "Courtesy of MAZDA MOTORS CORP."),
    H(1, 219, "FRONT SHOCK ABSORBER AND COIL SPRING REMOVAL/INSTALLATION"),
    L(1, 185, "CAUTION: Performing the following procedures without first removing the ABS", { sans: true }),
    L(1, 171, "wheel-speed sensor may possibly cause an open circuit.", { sans: true }),
    L(1, 88, "1. Remove the front suspension tower bar. (See FRONT SUSPENSION TOWER BAR"),
    L(1, 75, "REMOVAL/INSTALLATION .)"),
    L(2, 763, "2007 Mazda MX-5 Miata Sport", { sans: true }),
    L(2, 694, "2. Remove in the order indicated in the table."),
    L(2, 677, "3. Install in the reverse order of removal."),
    L(2, 600, "CAMSHAFT REMOVAL NOTE"),
    L(2, 580, "Hold the camshaft.", { bullet: true }),
    H(2, 234, "HOOD STRIKER REMOVAL/INSTALLATION[ADVANCED KEYLESS"),
    H(2, 218, "SYSTEM]"),
    L(2, 200, "1. Remove the striker."),
  ];
  const procs = segment(lines);

  it("splits at 15pt headings and drops the page-1 preamble and running headers", () => {
    expect(procs.map((p) => p.title)).toEqual([
      "FRONT SUSPENSION LOCATION INDEX",
      "FRONT SHOCK ABSORBER AND COIL SPRING REMOVAL/INSTALLATION",
      "HOOD STRIKER REMOVAL/INSTALLATION [ADVANCED KEYLESS SYSTEM]",
    ]);
  });
  it("records figures with pages", () => {
    expect(procs[0].figures).toEqual([
      { label: "Fig. 1", caption: "Identifying Location Of Front Suspension Components", page: 1 },
    ]);
  });
  it("builds steps, callouts, subheadings and wraps continuation lines", () => {
    const p = procs[1];
    expect(p.pageStart).toBe(1);
    expect(p.pageEnd).toBe(2);
    expect(p.blocks.map((b) => b.kind)).toEqual(["caution", "step", "step", "step", "heading", "text"]);
    expect(p.blocks[0].text).toContain("ABS wheel-speed sensor may possibly");
    expect(p.blocks[1]).toMatchObject({ n: 1, text: expect.stringContaining("TOWER BAR REMOVAL/INSTALLATION .)") });
    expect(p.blocks[5].text).toBe("• Hold the camshaft.");
    expect(p.crossRefs).toEqual(["FRONT SUSPENSION TOWER BAR REMOVAL/INSTALLATION"]);
  });
  it("gives identical content identical hashes", () => {
    expect(segment(lines)[1].hash).toBe(procs[1].hash);
  });
});

describe("cross references", () => {
  it("handles parentheses inside the target title", () => {
    expect(extractCrossRefs("Remove it. (See CRANKSHAFT POSITION (CKP) SENSOR REMOVAL/INSTALLATION [LF] .)")).toEqual([
      "CRANKSHAFT POSITION (CKP) SENSOR REMOVAL/INSTALLATION [LF]",
    ]);
  });
});

describe("titles", () => {
  it("prettifies while keeping acronyms and codes", () => {
    expect(prettyTitle("CRANKSHAFT POSITION (CKP) SENSOR REMOVAL/INSTALLATION [LF]")).toBe(
      "Crankshaft Position (CKP) Sensor Removal/Installation [LF]",
    );
    expect(prettyTitle("FRONT SHOCK ABSORBER AND COIL SPRING REMOVAL/INSTALLATION")).toBe(
      "Front Shock Absorber and Coil Spring Removal/Installation",
    );
  });
  it("slugifies", () => {
    expect(slugify("Battery Removal/Installation [LF]")).toBe("battery-removal-installation");
  });
  it("titleKey ignores spacing differences", () => {
    expect(titleKey("HOOD STRIKER[ADVANCED KEYLESS SYSTEM]")).toBe(titleKey("HOOD STRIKER [ADVANCED KEYLESS  SYSTEM]"));
  });
});

describe("overhaul (caps-heading) manuals", () => {
  it("accepts ordinal headings and merges a two-line heading", () => {
    const procs = segment(
      [
        L(27, 309, "1ST/2ND GEAR COMPONENT, 5TH/6TH GEAR COMPONENT AND COUNTERSHAFT"),
        L(27, 295, "DISASSEMBLY"),
        L(27, 260, "1. Remove the countershaft."),
      ],
      { capsHeadings: true },
    );
    expect(procs.map((p) => p.title)).toEqual(["1ST/2ND GEAR COMPONENT, 5TH/6TH GEAR COMPONENT AND COUNTERSHAFT DISASSEMBLY"]);
  });

  it("treats a caps line above a table header as a caption, not a section", () => {
    const procs = segment(
      [
        L(85, 500, "REVERSE GEAR COMPONENT ASSEMBLY"),
        L(85, 470, "1. Install the retaining ring."),
        L(85, 285, "REVERSE IDLER GEAR RETAINING RING"),
        L(85, 270, "Thickness (mm {in})"),
        L(85, 254, "1.5 {0.059}"),
      ],
      { capsHeadings: true },
    );
    expect(procs).toHaveLength(1);
    expect(procs[0].blocks.some((b) => b.text.includes("REVERSE IDLER GEAR RETAINING RING"))).toBe(true);
  });
});
