"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  ArrowLeft,
  ArrowRight,
  Columns2,
  FileImage,
  Gauge,
  Info,
  ListOrdered,
  Sparkles,
  TriangleAlert,
  Wrench,
} from "lucide-react";
import type { Block, PairStatus, Procedure, ProcedureVariant, SourceYears } from "@/lib/types";
import { cx, yearLabel } from "@/lib/format";
import { torqueIn, UNIT_LABEL, type TorqueUnit } from "@/lib/units";
import { usePrefs } from "./Prefs";
import { Segmented } from "./Segmented";
import { PdfViewer } from "./PdfViewer";
import { Badge, StatusBadge } from "./ui";

export interface ManualInfo {
  title: string;
  pdfUrl: string;
}

type Tab = "summary" | "steps" | "torque" | "diagrams";

export function ProcedureView({
  procedure,
  groupTitle,
  groupYears,
  manuals,
  prev,
  next,
}: {
  procedure: Procedure;
  groupTitle: string;
  /** years for which the manual group has a (working) PDF */
  groupYears: SourceYears[];
  manuals: Record<string, ManualInfo>;
  prev?: { slug: string; title: string };
  next?: { slug: string; title: string };
}) {
  const { year, setYear, unit, setUnit } = usePrefs();
  const years = Object.keys(procedure.variants) as SourceYears[];
  const shownYear: SourceYears = procedure.variants[year] ? year : years[0];
  const v = procedure.variants[shownYear]!;
  const manual = manuals[v.manualId];

  const [selectedTab, setTab] = useState<Tab>(v.summary ? "summary" : "steps");
  // Switching year can land on a variant without a summary.
  const tab: Tab = selectedTab === "summary" && !v.summary ? "steps" : selectedTab;
  const [focus, setFocus] = useState<{ page: number; key: number }>();
  const [compare, setCompare] = useState(false);

  // Deep links from the torque table: #p12 opens the diagrams tab at source page 12.
  useEffect(() => {
    const m = window.location.hash.match(/^#p(\d+)$/);
    if (m) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the URL hash
      setTab("diagrams");
      setFocus({ page: Number(m[1]), key: Date.now() });
    }
  }, []);

  const showPage = (page: number) => {
    setTab("diagrams");
    setFocus({ page, key: Date.now() });
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode; count?: number; hidden?: boolean }[] = [
    { id: "summary", label: "Summary", icon: <Sparkles className="size-4" />, hidden: !v.summary },
    { id: "steps", label: "Factory procedure", icon: <ListOrdered className="size-4" /> },
    { id: "torque", label: "Torque", icon: <Gauge className="size-4" />, count: v.torque.length },
    { id: "diagrams", label: "Diagrams", icon: <FileImage className="size-4" />, count: v.figures.length },
  ];

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Badge tone="blue" className="text-sm">
          Showing {yearLabel(shownYear)} source
        </Badge>
        <StatusBadge status={procedure.status} diffKind={procedure.diffKind} />
        {years.length === 2 && (
          <Segmented
            label="Model-year source for this procedure"
            size="sm"
            value={shownYear}
            onChange={setYear}
            options={years.map((y) => ({ value: y, label: yearLabel(y) }))}
          />
        )}
        {procedure.status === "differs" && (
          <button
            onClick={() => setCompare((c) => !c)}
            className={cx(
              "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium",
              compare ? "border-accent bg-accent/10 text-accent" : "border-line text-muted hover:text-fg",
            )}
          >
            <Columns2 className="size-3.5" /> {compare ? "Close comparison" : "Compare years"}
          </button>
        )}
        <span className="text-xs text-muted">
          {manual?.title} · source pages {v.pageStart}
          {v.pageEnd !== v.pageStart ? `–${v.pageEnd}` : ""}
        </span>
      </div>

      <YearNotice
        preferred={year}
        shown={shownYear}
        groupTitle={groupTitle}
        groupHasPreferred={groupYears.includes(year)}
        status={procedure.status}
        diffKind={procedure.diffKind}
      />

      {compare && procedure.variants["2006-2007"] && procedure.variants["2008-2009"] ? (
        <CompareView a={procedure.variants["2006-2007"]} b={procedure.variants["2008-2009"]} />
      ) : (
        <>
          <div role="tablist" className="mb-5 flex gap-1 overflow-x-auto border-b border-line">
            {tabs.filter((t) => !t.hidden).map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cx(
                  "-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium",
                  tab === t.id ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg",
                )}
              >
                {t.icon}
                {t.label}
                {t.count ? <span className="rounded bg-panel-2 px-1.5 text-xs text-muted">{t.count}</span> : null}
              </button>
            ))}
          </div>

          {tab === "summary" && <SummaryTab v={v} onSteps={() => setTab("steps")} />}
          {tab === "steps" && <StepsTab v={v} onFigure={showPage} />}
          {tab === "torque" && <TorqueTab v={v} unit={unit} setUnit={setUnit} onPage={showPage} />}
          {tab === "diagrams" && manual && (
            <div>
              {v.figures.length > 0 && (
                <div className="mb-4 flex flex-wrap gap-1.5">
                  {v.figures.map((f, i) => (
                    <button
                      key={i}
                      onClick={() => showPage(f.page)}
                      className="rounded-lg border border-line bg-panel px-2.5 py-1.5 text-left text-xs hover:border-accent/50"
                      title={f.caption}
                    >
                      <b>{f.label}</b> <span className="text-muted">· p{f.page}</span>
                      <span className="block max-w-64 truncate text-muted">{f.caption}</span>
                    </button>
                  ))}
                </div>
              )}
              <PdfViewer
                url={manual.pdfUrl}
                from={v.pageStart}
                to={v.pageEnd}
                focusPage={focus?.page}
                focusKey={focus?.key}
                title={procedure.title}
              />
            </div>
          )}
        </>
      )}

      <nav className="mt-10 grid gap-3 border-t border-line pt-6 sm:grid-cols-2">
        {prev ? (
          <Link href={`/procedures/${prev.slug}`} className="group rounded-xl border border-line bg-panel p-4 hover:border-accent/50">
            <span className="flex items-center gap-1 text-xs text-muted">
              <ArrowLeft className="size-3.5" /> Previous in {groupTitle}
            </span>
            <span className="mt-1 block font-medium group-hover:text-accent">{prev.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link
            href={`/procedures/${next.slug}`}
            className="group rounded-xl border border-line bg-panel p-4 text-right hover:border-accent/50"
          >
            <span className="flex items-center justify-end gap-1 text-xs text-muted">
              Next in {groupTitle} <ArrowRight className="size-3.5" />
            </span>
            <span className="mt-1 block font-medium group-hover:text-accent">{next.title}</span>
          </Link>
        )}
      </nav>
    </div>
  );
}

function YearNotice({
  preferred,
  shown,
  groupTitle,
  groupHasPreferred,
  status,
  diffKind,
}: {
  preferred: SourceYears;
  shown: SourceYears;
  groupTitle: string;
  groupHasPreferred: boolean;
  status: PairStatus;
  diffKind?: "text" | "captions";
}) {
  if (preferred !== shown) {
    return (
      <Notice tone="amber" icon={<TriangleAlert className="size-5" />}>
        {groupHasPreferred ? (
          <>
            The {yearLabel(preferred)} {groupTitle} manual doesn&apos;t include this procedure. Showing the{" "}
            {yearLabel(shown)} version.
          </>
        ) : (
          <>
            There is no {yearLabel(preferred)} source for {groupTitle}. Showing the {yearLabel(shown)} procedure.
          </>
        )}{" "}
        Check it against the car you&apos;re working on.
      </Notice>
    );
  }
  if (status === "differs" && diffKind === "text") {
    return (
      <Notice tone="amber" icon={<Columns2 className="size-5" />}>
        The 2006–2007 and 2008–2009 manuals word this procedure differently. Use <b>Compare years</b> to see both
        side by side before you start.
      </Notice>
    );
  }
  return null;
}

function Notice({
  tone,
  icon,
  children,
}: {
  tone: "amber" | "red" | "blue";
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  const tones = {
    amber: "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200",
    red: "border-red-500/40 bg-red-500/10 text-red-800 dark:text-red-200",
    blue: "border-sky-500/40 bg-sky-500/10 text-sky-900 dark:text-sky-200",
  };
  return (
    <div className={cx("mb-5 flex gap-3 rounded-xl border p-3.5 text-sm", tones[tone])}>
      <span className="shrink-0">{icon}</span>
      <div>{children}</div>
    </div>
  );
}

/* ---------------- Summary ---------------- */

function SummaryTab({ v, onSteps }: { v: ProcedureVariant; onSteps: () => void }) {
  const s = v.summary;
  if (!s)
    return (
      <div className="rounded-xl border border-dashed border-line p-6 text-sm text-muted">
        There&apos;s no generated summary for this procedure yet.{" "}
        <button className="text-accent underline" onClick={onSteps}>
          Read the factory procedure
        </button>
        .
      </div>
    );
  return (
    <div className="space-y-6">
      <Notice tone="blue" icon={<Sparkles className="size-5" />}>
        Generated summary of the {yearLabel(v.sourceYears)} factory procedure. Check values against the{" "}
        <button className="underline" onClick={onSteps}>
          factory text
        </button>{" "}
        and diagrams before relying on them.
      </Notice>
      <p className="text-lg leading-relaxed">{s.overview}</p>

      {s.cautions.length > 0 && (
        <div className="space-y-2">
          {s.cautions.map((c, i) => (
            <Callout key={i} kind="warning" text={c} />
          ))}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {s.removeFirst.length > 0 && (
          <SummaryList title="Remove / do first" items={s.removeFirst} icon={<ListOrdered className="size-4" />} ordered />
        )}
        {s.specialTools.length > 0 && (
          <SummaryList title="Special tools" items={s.specialTools} icon={<Wrench className="size-4" />} />
        )}
      </div>

      {s.steps.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">Steps</h2>
          <ol className="space-y-2">
            {s.steps.map((step, i) => (
              <li key={i} className="flex gap-3 rounded-xl border border-line bg-panel p-3.5">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent/10 text-sm font-semibold text-accent">
                  {i + 1}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {s.notes && <Callout kind="note" text={s.notes} />}
    </div>
  );
}

function SummaryList({
  title,
  items,
  icon,
  ordered,
}: {
  title: string;
  items: string[];
  icon: React.ReactNode;
  ordered?: boolean;
}) {
  const L = ordered ? "ol" : "ul";
  return (
    <section className="rounded-xl border border-line bg-panel p-4">
      <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-muted">
        {icon}
        {title}
      </h2>
      <L className={cx("space-y-1 pl-5", ordered ? "list-decimal" : "list-disc")}>
        {items.map((it, i) => (
          <li key={i}>{it}</li>
        ))}
      </L>
    </section>
  );
}

/* ---------------- Factory steps ---------------- */

const normKey = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

function useRefMap(v: ProcedureVariant) {
  return useMemo(() => {
    const m = new Map<string, string>();
    for (const r of v.crossRefs) if (r.slug) m.set(normKey(r.text), r.slug);
    return m;
  }, [v]);
}

/** Turns "(See FRONT WHEEL ALIGNMENT .)" into links when the target exists. */
function RichText({ text, refs }: { text: string; refs: Map<string, string> }) {
  const parts: React.ReactNode[] = [];
  const re = /\(See\s+([^()]+?(?:\([^()]*\)[^()]*?)*)\s*\.\s*\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    parts.push(text.slice(last, m.index));
    const slug = refs.get(normKey(m[1]));
    parts.push(
      slug ? (
        <Link key={m.index} href={`/procedures/${slug}`} className="font-medium text-accent underline-offset-2 hover:underline">
          (See {m[1].trim()})
        </Link>
      ) : (
        <span key={m.index} className="text-muted" title="Not included in the available sources">
          (See {m[1].trim()})
        </span>
      ),
    );
    last = m.index + m[0].length;
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
}

function Callout({ kind, text, refs }: { kind: "caution" | "warning" | "note"; text: string; refs?: Map<string, string> }) {
  const cfg = {
    warning: { cls: "border-red-500/50 bg-red-500/10", icon: <AlertOctagon className="size-5 text-red-500" />, label: "Warning" },
    caution: { cls: "border-amber-500/50 bg-amber-500/10", icon: <TriangleAlert className="size-5 text-amber-500" />, label: "Caution" },
    note: { cls: "border-sky-500/40 bg-sky-500/10", icon: <Info className="size-5 text-sky-500" />, label: "Note" },
  }[kind];
  return (
    <div className={cx("flex gap-3 rounded-xl border p-3.5", cfg.cls)}>
      <span className="shrink-0">{cfg.icon}</span>
      <div className="min-w-0 whitespace-pre-line leading-relaxed">
        <span className="mr-1.5 text-xs font-bold uppercase tracking-wider">{cfg.label}</span>
        {refs ? <RichText text={text} refs={refs} /> : text}
      </div>
    </div>
  );
}

function BlockView({ b, refs, onFigure }: { b: Block; refs: Map<string, string>; onFigure: (page: number) => void }) {
  switch (b.kind) {
    case "step":
      return (
        <div className="flex gap-3 py-1.5">
          <span className="w-7 shrink-0 pt-0.5 text-right font-mono text-sm font-semibold text-accent">{b.n}.</span>
          <p className="min-w-0 leading-relaxed">
            <RichText text={b.text} refs={refs} />
          </p>
        </div>
      );
    case "caution":
    case "warning":
    case "note":
      return (
        <div className="py-1.5">
          <Callout kind={b.kind} text={b.text} refs={refs} />
        </div>
      );
    case "figure":
      return (
        <button
          onClick={() => onFigure(b.page)}
          className="my-2 flex w-full items-center gap-3 rounded-xl border border-line bg-panel-2 p-3 text-left text-sm hover:border-accent/50"
        >
          <FileImage className="size-5 shrink-0 text-accent" />
          <span className="min-w-0 flex-1">{b.text}</span>
          <span className="shrink-0 text-xs text-muted">View p{b.page} →</span>
        </button>
      );
    case "heading":
      return <h3 className="mt-5 mb-1 text-sm font-semibold uppercase tracking-wider text-fg">{b.text}</h3>;
    default:
      return (
        <p className="whitespace-pre-line py-1 pl-10 leading-relaxed text-fg/90">
          <RichText text={b.text} refs={refs} />
        </p>
      );
  }
}

function StepsTab({ v, onFigure }: { v: ProcedureVariant; onFigure: (page: number) => void }) {
  const refs = useRefMap(v);
  return (
    <div>
      <p className="mb-4 text-xs text-muted">
        Text extracted from the factory PDF. Tables and exploded-view diagrams are images in the original, so open the
        figure links or the Diagrams tab for those.
      </p>
      <div className="rounded-xl border border-line bg-panel p-4 sm:p-5">
        {v.blocks.map((b, i) => (
          <BlockView key={i} b={b} refs={refs} onFigure={onFigure} />
        ))}
      </div>
    </div>
  );
}

/* ---------------- Torque ---------------- */

function TorqueTab({
  v,
  unit,
  setUnit,
  onPage,
}: {
  v: ProcedureVariant;
  unit: TorqueUnit;
  setUnit: (u: TorqueUnit) => void;
  onPage: (p: number) => void;
}) {
  if (!v.torque.length)
    return (
      <div className="rounded-xl border border-dashed border-line p-6 text-sm text-muted">
        No torque specifications found for this procedure.
      </div>
    );
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-sm text-muted">{v.torque.length} specs</span>
        <Segmented
          label="Torque unit"
          size="sm"
          value={unit}
          onChange={setUnit}
          options={(["nm", "ftlbf", "inlbf"] as const).map((u) => ({ value: u, label: UNIT_LABEL[u] }))}
        />
      </div>
      <div className="overflow-x-auto rounded-xl border border-line bg-panel">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Fastener</th>
              <th className="px-4 py-2.5 text-right font-semibold">{UNIT_LABEL[unit]}</th>
              <th className="hidden px-4 py-2.5 font-semibold md:table-cell">As printed</th>
              <th className="px-4 py-2.5 font-semibold">Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {v.torque.map((t, i) => (
              <tr key={i} className="hover:bg-panel-2">
                <td className="px-4 py-2.5">{t.fastener || <span className="text-muted">Unnamed fastener</span>}</td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-base font-semibold tabular-nums">
                  {torqueIn(unit, t)}
                </td>
                <td className="hidden px-4 py-2.5 text-xs text-muted md:table-cell">
                  {[`${t.nm} N·m`, t.kgf, t.ftlbf, t.inlbf].filter(Boolean).join(" · ")}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5">
                  <button onClick={() => onPage(t.page)} className="text-xs text-accent hover:underline">
                    {t.source === "figure" ? `${t.figure ?? "Diagram"}` : "Text"} · p{t.page}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">
        Values marked as diagram values were read from the figures by AI. Confirm them on the page before torquing.
      </p>
    </div>
  );
}

/* ---------------- Compare ---------------- */

function CompareView({ a, b }: { a: ProcedureVariant; b: ProcedureVariant }) {
  const refsA = useRefMap(a);
  const refsB = useRefMap(b);
  const textA = new Set(a.blocks.map((x) => x.text));
  const textB = new Set(b.blocks.map((x) => x.text));
  const col = (v: ProcedureVariant, refs: Map<string, string>, other: Set<string>) => (
    <div className="min-w-0 rounded-xl border border-line bg-panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <Badge tone="blue">{yearLabel(v.sourceYears)}</Badge>
        <span className="text-xs text-muted">
          pages {v.pageStart}–{v.pageEnd}
        </span>
      </div>
      {v.blocks.map((blk, i) => (
        <div
          key={i}
          className={cx(!other.has(blk.text) && "-mx-2 rounded-lg bg-amber-500/15 px-2 ring-1 ring-amber-500/30")}
        >
          <BlockView b={blk} refs={refs} onFigure={() => {}} />
        </div>
      ))}
    </div>
  );
  return (
    <div>
      <p className="mb-3 text-sm text-muted">
        Blocks highlighted in amber don&apos;t appear word-for-word in the other year. Some highlights are only
        line-wrapping or table-layout differences from text extraction.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        {col(a, refsA, textB)}
        {col(b, refsB, textA)}
      </div>
    </div>
  );
}
