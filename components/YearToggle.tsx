"use client";

import { usePrefs } from "./Prefs";
import { Segmented } from "./Segmented";

export function YearToggle({ size }: { size?: "sm" | "md" }) {
  const { year, setYear } = usePrefs();
  return (
    <Segmented
      label="Model year source"
      size={size}
      value={year}
      onChange={setYear}
      options={[
        { value: "2006-2007", label: "2006–07", title: "Show procedures from the 2006–2007 manuals" },
        { value: "2008-2009", label: "2008–09", title: "Show procedures from the 2008–2009 manuals" },
      ]}
    />
  );
}
