"use client";

import { useState } from "react";
import { cx } from "@/lib/format";
import { fromDisplay, toDisplay, type UnitDef } from "@/lib/suspension/units";

/** Number input that shows an SI value in a display unit. Keeps the typed text while focused. */
export function NumField({
  si,
  onChange,
  unit,
  step,
  label,
  disabled,
  className,
}: {
  si: number;
  onChange: (si: number) => void;
  unit: UnitDef;
  step?: number;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (Number.isFinite(si) ? String(Number(toDisplay(si, unit).toFixed(unit.digits + 1))) : "");
  return (
    <span className={cx("inline-flex items-center gap-1", className)}>
      <input
        type="number"
        inputMode="decimal"
        aria-label={label}
        title={label}
        disabled={disabled}
        step={step ?? 10 ** -unit.digits}
        value={shown}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = parseFloat(e.target.value);
          if (Number.isFinite(n)) onChange(fromDisplay(n, unit));
        }}
        onBlur={() => setDraft(null)}
        className="w-full min-w-0 rounded-md border border-line bg-bg px-2 py-1.5 text-right font-mono text-sm tabular-nums outline-none focus:border-accent disabled:cursor-not-allowed disabled:bg-panel-2 disabled:text-muted"
      />
      <span className="w-14 shrink-0 text-xs text-muted">{unit.label}</span>
    </span>
  );
}
