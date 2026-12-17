import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { getGroups, getSystem, getSystems } from "@/lib/content";
import type { SourceYears } from "@/lib/types";
import { Badge, Breadcrumbs, PageTitle, YearBadges } from "@/components/ui";

export function generateStaticParams() {
  return getSystems().map((s) => ({ system: s.id }));
}

export async function generateMetadata({ params }: PageProps<"/systems/[system]">) {
  const { system } = await params;
  return { title: getSystem(system)?.name };
}

export default async function SystemPage({ params }: PageProps<"/systems/[system]">) {
  const { system } = await params;
  const s = getSystem(system);
  if (!s) notFound();
  const groups = getGroups().filter((g) => g.system === s.id);

  return (
    <div className="mx-auto max-w-5xl">
      <Breadcrumbs items={[{ href: "/", label: "Systems" }, { label: s.name }]} />
      <PageTitle sub={s.description}>{s.name}</PageTitle>
      <div className="grid gap-3">
        {groups.map((g) => {
          const years = Object.keys(g.manuals) as SourceYears[];
          const unavailable = Object.values(g.manuals).every((m) => m?.unavailable);
          const torque = g.procedures.reduce((a, p) => a + p.torqueCount, 0);
          const differs = g.procedures.filter((p) => p.diffKind === "text").length;
          return (
            <Link
              key={g.slug}
              href={`/manuals/${g.slug}`}
              className="group flex flex-col gap-3 rounded-xl border border-line bg-panel p-4 hover:border-accent/50 sm:flex-row sm:items-center"
            >
              <FileText className="size-6 shrink-0 text-muted group-hover:text-accent" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold group-hover:text-accent">{g.title}</div>
                <div className="mt-1 text-sm text-muted">
                  {unavailable
                    ? "PDF missing from source site"
                    : g.documentOnly
                      ? "Full PDF document"
                      : `${g.procedures.length} procedures${torque ? ` · ${torque} torque specs` : ""}`}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {differs > 0 && <Badge tone="amber">{differs} differ by year</Badge>}
                <YearBadges years={years} />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
