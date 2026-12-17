"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { ChevronDown, ChevronUp, ExternalLink, Loader2, Minus, Plus } from "lucide-react";
import { cx } from "@/lib/format";

// Must be configured in the same module that renders <Document>/<Page>.
pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

const PDF_OPTIONS = { disableAutoFetch: true, disableStream: false } as const;
const LETTER = 792 / 612;

export interface PdfViewerProps {
  url: string;
  /** 1-based inclusive page range to show (defaults to whole document) */
  from?: number;
  to?: number;
  /** page to scroll to once loaded / whenever it changes */
  focusPage?: number;
  focusKey?: number;
  title?: string;
}

export default function PdfViewerImpl({ url, from, to, focusPage, focusKey, title }: PdfViewerProps) {
  const [numPages, setNumPages] = useState<number>();
  const [error, setError] = useState<string>();
  const [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(800);
  const [current, setCurrent] = useState(from ?? 1);
  const [visible, setVisible] = useState<Set<number>>(new Set());
  const wrap = useRef<HTMLDivElement>(null);
  const pageEls = useRef(new Map<number, HTMLDivElement>());

  const first = from ?? 1;
  const last = Math.min(to ?? numPages ?? first, numPages ?? Infinity);
  const pages = useMemo(() => {
    if (!numPages) return [];
    const out = [];
    for (let p = first; p <= last; p++) out.push(p);
    return out;
  }, [numPages, first, last]);

  // Fit to container width.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.min(1100, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Lazy render: only pages near the viewport get a canvas.
  useEffect(() => {
    if (!pages.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        setVisible((prev) => {
          const n = new Set(prev);
          for (const e of entries) {
            const p = Number((e.target as HTMLElement).dataset.page);
            if (e.isIntersecting) n.add(p);
          }
          return n;
        });
        const top = entries
          .filter((e) => e.isIntersecting && e.intersectionRatio > 0.3)
          .map((e) => Number((e.target as HTMLElement).dataset.page))
          .sort((a, b) => a - b)[0];
        if (top) setCurrent(top);
      },
      { rootMargin: "800px 0px", threshold: [0, 0.3] },
    );
    pageEls.current.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pages]);

  const scrollTo = useCallback((p: number) => {
    const el = pageEls.current.get(p);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  useEffect(() => {
    if (focusPage && numPages) {
      const t = setTimeout(() => scrollTo(focusPage), 50);
      return () => clearTimeout(t);
    }
  }, [focusPage, focusKey, numPages, scrollTo]);

  const pageWidth = Math.round(width * zoom);

  return (
    <div ref={wrap} className="w-full">
      <div className="sticky top-16 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel/95 p-2 backdrop-blur">
        <div className="flex items-center gap-1">
          <IconBtn label="Previous page" onClick={() => scrollTo(Math.max(first, current - 1))}>
            <ChevronUp className="size-4" />
          </IconBtn>
          <IconBtn label="Next page" onClick={() => scrollTo(Math.min(last, current + 1))}>
            <ChevronDown className="size-4" />
          </IconBtn>
        </div>
        <span className="text-sm tabular-nums text-muted">
          {numPages ? (
            <>
              Page <b className="text-fg">{current}</b>
              {from || to ? ` (pages ${first}–${last} of ${numPages})` : ` of ${numPages}`}
            </>
          ) : (
            "Loading…"
          )}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <IconBtn label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}>
            <Minus className="size-4" />
          </IconBtn>
          <button
            onClick={() => setZoom(1)}
            className="min-w-14 rounded-md px-2 py-1.5 text-sm tabular-nums text-muted hover:bg-panel-2 hover:text-fg"
            title="Fit width"
          >
            {Math.round(zoom * 100)}%
          </button>
          <IconBtn label="Zoom in" onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}>
            <Plus className="size-4" />
          </IconBtn>
          <a
            href={`${url}#page=${current}`}
            target="_blank"
            rel="noopener"
            className="ml-1 flex items-center gap-1 rounded-md px-2 py-1.5 text-sm text-muted hover:bg-panel-2 hover:text-fg"
            title="Open the original PDF in a new tab"
          >
            <ExternalLink className="size-4" /> <span className="hidden sm:inline">Original PDF</span>
          </a>
        </div>
      </div>

      <div className="overflow-x-auto">
        <Document
          file={url}
          options={PDF_OPTIONS}
          onLoadSuccess={(pdf) => setNumPages(pdf.numPages)}
          onLoadError={(e) => setError(e.message)}
          loading={<Spinner />}
          error={
            <div className="rounded-xl border border-line bg-panel p-6 text-sm text-muted">
              Couldn&apos;t load the PDF{error ? ` (${error})` : ""}.{" "}
              <a className="text-accent underline" href={url} target="_blank" rel="noopener">
                Open it directly
              </a>
              .
            </div>
          }
          className="flex flex-col items-center gap-4"
        >
          {pages.map((p) => (
            <div
              key={p}
              data-page={p}
              ref={(el) => {
                if (el) pageEls.current.set(p, el);
                else pageEls.current.delete(p);
              }}
              className="scroll-mt-32 overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-line"
              style={{ width: pageWidth, minHeight: Math.round(pageWidth * LETTER) }}
              aria-label={`${title ?? "PDF"} page ${p}`}
            >
              {visible.has(p) ? (
                <Page
                  pageNumber={p}
                  width={pageWidth}
                  renderTextLayer={false}
                  renderAnnotationLayer={false}
                  loading={<Spinner />}
                />
              ) : null}
            </div>
          ))}
        </Document>
      </div>
    </div>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cx("grid size-9 place-items-center rounded-md text-muted hover:bg-panel-2 hover:text-fg")}
    >
      {children}
    </button>
  );
}

function Spinner() {
  return (
    <div className="grid h-40 w-full place-items-center text-muted">
      <Loader2 className="size-6 animate-spin" />
    </div>
  );
}
