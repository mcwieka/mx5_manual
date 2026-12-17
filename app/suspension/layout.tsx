import { Breadcrumbs } from "@/components/ui";
import { SuspensionTabs } from "@/components/suspension/SuspensionTabs";

export default function SuspensionLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[1500px]">
      <Breadcrumbs items={[{ href: "/", label: "Home" }, { label: "Suspension modeling (2009 NC2)" }]} />
      <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-muted">
        <b className="text-fg">Estimated geometry.</b> Mazda doesn&apos;t publish NC hardpoint coordinates. The default
        points are a plausible 2009 NC2 layout built from published wheelbase, track and tyre sizes and the link layout
        in the factory manual. The spring, bar and mass defaults are approximate too. Use them to explore trends, and
        enter measured values before relying on the numbers. Your edits are saved in this browser only.
      </div>
      <SuspensionTabs />
      <div className="pt-5">{children}</div>
    </div>
  );
}
