import { getSystems, getTorque } from "@/lib/content";
import { Breadcrumbs, PageTitle } from "@/components/ui";
import { TorqueTable } from "@/components/TorqueTable";

export const metadata = { title: "Torque specifications" };

export default function TorquePage() {
  const systems = getSystems();
  const order = new Map(systems.map((s, i) => [s.id, i]));
  const rows = getTorque().sort(
    (a, b) => (order.get(a.system) ?? 0) - (order.get(b.system) ?? 0) || a.procedureTitle.localeCompare(b.procedureTitle),
  );
  return (
    <div className="mx-auto max-w-5xl">
      <Breadcrumbs items={[{ href: "/", label: "Home" }, { label: "Torque specifications" }]} />
      <PageTitle
        sub={
          rows.some((r) => r.source === "figure")
            ? "All tightening torques from the factory procedures, grouped by procedure. Values read from diagrams are marked so you can check them on the source page."
            : "Tightening torques printed in the factory procedure text, grouped by procedure. Many more are printed only inside the exploded-view diagrams, so check the Diagrams tab of each procedure too."
        }
      >
        Torque quick reference
      </PageTitle>
      <TorqueTable rows={rows} systems={systems.map((s) => ({ id: s.id, name: s.name }))} />
    </div>
  );
}
