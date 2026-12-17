export type SourceYears = "2006-2007" | "2008-2009";
export const SOURCE_YEARS: SourceYears[] = ["2006-2007", "2008-2009"];
export const YEAR_LABEL: Record<SourceYears, string> = {
  "2006-2007": "2006–2007",
  "2008-2009": "2008–2009",
};

export type SystemId =
  | "engine"
  | "fuel-emissions"
  | "cooling-lubrication"
  | "drivetrain"
  | "suspension-steering"
  | "brakes"
  | "electrical"
  | "body-interior"
  | "hvac"
  | "general";

export interface SystemInfo {
  id: SystemId;
  name: string;
  description: string;
}

/** One PDF from one source index. */
export interface Manual {
  id: string; // `${sourceYears}/${fileStem}`
  sourceYears: SourceYears;
  title: string;
  /** Year range printed in the manual title, when it differs from the source (e.g. "2006-2008"). */
  coveredYears?: string;
  file: string;
  sourceUrl: string;
  blobUrl?: string;
  pages?: number;
  bytes?: number;
  /** Source link is dead (site returns an HTML page instead of the PDF). */
  unavailable?: boolean;
  /** Manuals with the same group are the same document across model-year sources. */
  group: string;
  system: SystemId;
}

export interface ProcedureRef {
  slug: string;
  title: string;
  status: PairStatus;
  diffKind?: "text" | "captions";
  years: SourceYears[];
  /** has a generated summary */
  summarized?: boolean;
  torqueCount: number;
}

/** A manual group = the same manual across the two sources. */
export interface ManualGroup {
  slug: string;
  title: string;
  system: SystemId;
  manuals: Partial<Record<SourceYears, Manual>>;
  /** Shown as a PDF only (owner's manual, wiring diagrams) */
  documentOnly?: boolean;
  procedures: ProcedureRef[];
}

export interface SystemEntry extends SystemInfo {
  groups: string[];
}

export type BlockKind = "step" | "caution" | "warning" | "note" | "figure" | "text" | "heading";

export interface Block {
  kind: BlockKind;
  text: string;
  /** step number for kind=step */
  n?: number;
  /** 1-indexed page within the source PDF */
  page: number;
}

export interface Figure {
  label: string; // "Fig. 2"
  caption: string;
  page: number;
}

export interface TorqueSpec {
  /** What is being tightened (best-effort). */
  fastener: string;
  /** Displayed value as printed, e.g. "69-75". */
  nm: string;
  kgf?: string; // e.g. "7.1-7.6 kgf.m"
  ftlbf?: string;
  inlbf?: string;
  /** N·m bounds for sorting/unit conversion */
  nmMin: number;
  nmMax: number;
  source: "text" | "figure";
  page: number;
  figure?: string;
}

export interface ProcedureSummary {
  overview: string;
  removeFirst: string[];
  specialTools: string[];
  steps: string[];
  cautions: string[];
  notes?: string;
}

/** One procedure as it appears in one source PDF. */
export interface ProcedureVariant {
  manualId: string;
  sourceYears: SourceYears;
  title: string;
  pageStart: number;
  pageEnd: number;
  blocks: Block[];
  figures: Figure[];
  crossRefs: { text: string; slug?: string }[];
  torque: TorqueSpec[];
  summary?: ProcedureSummary;
  /** sha1 of normalized text, used for pairing + LLM cache */
  hash: string;
}

export type PairStatus = "identical" | "differs" | "single";

/** Canonical procedure page: one topic, up to two year variants. */
export interface Procedure {
  slug: string;
  title: string;
  group: string; // manual group slug
  system: SystemId;
  order: number; // order within the manual group
  status: PairStatus;
  /** For status "differs": whether wording differs, or only figure captions / text layout. */
  diffKind?: "text" | "captions";
  variants: Partial<Record<SourceYears, ProcedureVariant>>;
}

export interface TorqueRow extends TorqueSpec {
  procedureSlug: string;
  procedureTitle: string;
  system: SystemId;
  sourceYears: SourceYears[];
}
