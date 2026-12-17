/** Comparison key for titles: letters and digits only (PDF extraction is inconsistent about spaces). */
export function titleKey(title: string) {
  return title.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\[lf\]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90)
    .replace(/-+$/, "");
}

export function prettyTitle(t: string) {
  // Mitchell titles are ALL CAPS; keep acronyms/part codes, title-case the rest.
  const KEEP = new Set([
    "ABS", "DSC", "PCM", "TCM", "OBD", "DTC", "ECT", "IAT", "MAF", "CKP", "CMP", "TP", "APP", "EGR", "PCV", "EVAP",
    "HO2S", "A/C", "P/S", "SST", "ATF", "MT", "AT", "MTX", "ATX", "LF", "L3", "SRS", "LED", "HVAC", "VVT", "OCV",
    "CAN", "TPMS", "CD", "AM/FM", "VIN", "DLC", "MIL", "GND", "ID", "LH", "RH", "II", "I", "III", "IV", "NO.", "F1",
    "F2", "F3", "F4", "B1", "B2", "B3", "B4", "SJ6A-EL", "M15M-D", "P66M-D", "TDC", "BTDC", "ECU", "RKE", "TSB",
    "TNS", "BCM", "PJB", "IC", "HID", "AFS", "ESS", "DRL", "USB", "ODS", "PAD", "SAS", "DSC", "HU/CM",
  ]);
  const SMALL = new Set(["AND", "OR", "OF", "THE", "TO", "IN", "ON", "WITH", "FOR", "AT", "BY", "A", "AN"]);
  if (/[a-z]/.test(t)) return t;
  return t
    .split(/(\s+|\/|-|\(|\)|\[|\])/)
    .map((w, i) => {
      if (!w.trim() || /^[\s/()\[\]-]+$/.test(w)) return w;
      if (KEEP.has(w) || /\d/.test(w)) return w;
      if (i > 0 && SMALL.has(w)) return w.toLowerCase();
      return w.charAt(0) + w.slice(1).toLowerCase();
    })
    .join("")
    .replace(/\s+\[LF\]$/i, " [LF]");
}
