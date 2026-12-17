import type { SourceYears } from "./types";
export const yearLabel = (y: SourceYears | string) => y.replace("-", "–");
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** Mirrored copy in Vercel Blob when uploaded, otherwise the original source URL. */
export const pdfUrl = (m: { blobUrl?: string; sourceUrl: string }) => m.blobUrl ?? m.sourceUrl;
