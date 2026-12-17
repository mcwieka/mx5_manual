import { notFound } from "next/navigation";
import { getGroupProcedures, getGroups, getProcedure, getSystem } from "@/lib/content";
import type { SourceYears } from "@/lib/types";
import { pdfUrl } from "@/lib/format";
import { Breadcrumbs, PageTitle } from "@/components/ui";
import { ProcedureView, type ManualInfo } from "@/components/ProcedureView";

export function generateStaticParams() {
  return getGroups().flatMap((g) => getGroupProcedures(g.slug).map((p) => ({ slug: p.slug })));
}

export async function generateMetadata({ params }: PageProps<"/procedures/[slug]">) {
  const { slug } = await params;
  const hit = getProcedure(slug);
  return hit ? { title: hit.procedure.title, description: `${hit.group.title} · Mazda MX-5 NC factory procedure` } : {};
}

export default async function ProcedurePage({ params }: PageProps<"/procedures/[slug]">) {
  const { slug } = await params;
  const hit = getProcedure(slug);
  if (!hit) notFound();
  const { procedure, prev, next, group } = hit;
  const system = getSystem(group.system)!;

  const manuals: Record<string, ManualInfo> = {};
  const groupYears: SourceYears[] = [];
  for (const [y, m] of Object.entries(group.manuals)) {
    if (!m || m.unavailable) continue;
    manuals[m.id] = { title: m.title, pdfUrl: pdfUrl(m) };
    groupYears.push(y as SourceYears);
  }

  return (
    <div className="mx-auto max-w-5xl">
      <Breadcrumbs
        items={[
          { href: "/", label: "Systems" },
          { href: `/systems/${system.id}`, label: system.name },
          { href: `/manuals/${group.slug}`, label: group.title },
          { label: procedure.title },
        ]}
      />
      <PageTitle>{procedure.title}</PageTitle>
      <ProcedureView
        procedure={procedure}
        groupTitle={group.title}
        groupYears={groupYears}
        manuals={manuals}
        prev={prev && { slug: prev.slug, title: prev.title }}
        next={next && { slug: next.slug, title: next.title }}
      />
    </div>
  );
}
