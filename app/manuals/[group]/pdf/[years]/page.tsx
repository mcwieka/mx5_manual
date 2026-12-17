import { notFound } from "next/navigation";
import { getGroup, getGroups, getSystem } from "@/lib/content";
import type { SourceYears } from "@/lib/types";
import { pdfUrl, yearLabel } from "@/lib/format";
import { Breadcrumbs, PageTitle } from "@/components/ui";
import { PdfViewer } from "@/components/PdfViewer";

export function generateStaticParams() {
  return getGroups().flatMap((g) =>
    Object.entries(g.manuals)
      .filter(([, m]) => m && !m.unavailable)
      .map(([years]) => ({ group: g.slug, years })),
  );
}

export async function generateMetadata({ params }: PageProps<"/manuals/[group]/pdf/[years]">) {
  const { group, years } = await params;
  const g = getGroup(group);
  return { title: g ? `${g.title} (${yearLabel(years)}) PDF` : undefined };
}

export default async function ManualPdfPage({ params }: PageProps<"/manuals/[group]/pdf/[years]">) {
  const { group, years } = await params;
  const g = getGroup(group);
  const m = g?.manuals[years as SourceYears];
  if (!g || !m || m.unavailable) notFound();
  const system = getSystem(g.system)!;
  return (
    <div className="mx-auto max-w-5xl">
      <Breadcrumbs
        items={[
          { href: "/", label: "Systems" },
          { href: `/systems/${system.id}`, label: system.name },
          { href: `/manuals/${g.slug}`, label: g.title },
          { label: `${yearLabel(years)} PDF` },
        ]}
      />
      <PageTitle sub={`${yearLabel(years)} model-year source · ${m.pages ?? "?"} pages`}>{m.title}</PageTitle>
      <PdfViewer url={pdfUrl(m)} title={m.title} />
    </div>
  );
}
