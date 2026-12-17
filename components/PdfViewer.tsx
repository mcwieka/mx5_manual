"use client";

import dynamic from "next/dynamic";
import type { PdfViewerProps } from "./PdfViewerImpl";

// pdf.js touches browser-only APIs, so the viewer never renders on the server.
const Impl = dynamic(() => import("./PdfViewerImpl"), {
  ssr: false,
  loading: () => <div className="h-96 animate-pulse rounded-xl bg-panel-2" />,
});

export function PdfViewer(props: PdfViewerProps) {
  return <Impl {...props} />;
}
