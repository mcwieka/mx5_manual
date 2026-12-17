import Link from "next/link";
import { ArrowRight, Calculator, Rotate3d, Cog, Droplets, Fan, Fuel, Gauge, Lightbulb, BookOpen, CarFront, Disc3, Waypoints } from "lucide-react";
import { getGroups, getSystems, getTorque } from "@/lib/content";
import type { SystemId } from "@/lib/types";

const ICONS: Record<SystemId, React.ComponentType<{ className?: string }>> = {
  engine: Cog,
  "fuel-emissions": Fuel,
  "cooling-lubrication": Droplets,
  drivetrain: Waypoints,
  "suspension-steering": CarFront,
  brakes: Disc3,
  electrical: Lightbulb,
  "body-interior": CarFront,
  hvac: Fan,
  general: BookOpen,
};

export default function Home() {
  const systems = getSystems();
  const groups = getGroups();
  const torque = getTorque();
  const procCount = groups.reduce((a, g) => a + g.procedures.length, 0);
  const both = groups.filter((g) => Object.keys(g.manuals).length === 2).length;
  const fromFigures = torque.some((t) => t.source === "figure");
  const dead = groups.flatMap((g) => Object.values(g.manuals)).filter((m) => m?.unavailable);

  return (
    <div className="mx-auto max-w-6xl">
      <section className="mb-8 grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="rounded-2xl border border-line bg-panel p-6 sm:p-8">
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Mazda MX-5 Miata (NC) shop manual
          </h1>
          <p className="mt-3 max-w-2xl text-muted">
            {procCount} factory procedures from the 2006–2007 and 2008–2009 service manuals, merged into one place.
            Every procedure shows which model-year source it comes from. When both sources have it, you can switch
            between them or compare them side by side.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 text-sm">
            <Stat label="Manuals" value={groups.length} />
            <Stat label="Procedures" value={procCount} />
            <Stat label="Torque specs" value={torque.length} />
            <Stat label="Manuals in both sources" value={both} />
          </div>
        </div>
        <Link
          href="/torque"
          className="group flex flex-col justify-between rounded-2xl border border-line bg-panel p-6 hover:border-accent/50"
        >
          <Gauge className="size-8 text-accent" />
          <div>
            <h2 className="mt-4 text-xl font-semibold">Torque quick reference</h2>
            <p className="mt-1 text-sm text-muted">
              {fromFigures
                ? "Every tightening torque, including values read off the exploded-view diagrams."
                : "Tightening torques printed in the factory procedure text."}{" "}
              Filter by system and switch between N·m, ft·lbf and in·lbf.
            </p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent">
              Open torque table <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
        </Link>
      </section>

      <Link
        href="/suspension"
        className="group mb-8 flex flex-col gap-4 rounded-2xl border border-line bg-panel p-6 hover:border-accent/50 sm:flex-row sm:items-center"
      >
        <div className="flex shrink-0 gap-2 text-accent">
          <Rotate3d className="size-8" />
          <Calculator className="size-8" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold">Suspension modeling (2009 NC2)</h2>
          <p className="mt-1 text-sm text-muted">
            Articulate the front double wishbone and rear multi-link in 3D, with camber, toe, roll-centre and
            motion-ratio curves. A calculator gives ride and wheel-hop frequencies, roll stiffness, front roll couple
            and LLTD from your springs and bars.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-sm font-medium text-accent">
          Open <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </Link>

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">Systems</h2>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {systems.map((s) => {
          const Icon = ICONS[s.id];
          const gs = groups.filter((g) => g.system === s.id);
          const n = gs.reduce((a, g) => a + g.procedures.length, 0);
          return (
            <Link
              key={s.id}
              href={`/systems/${s.id}`}
              className="group rounded-xl border border-line bg-panel p-5 transition-colors hover:border-accent/50"
            >
              <div className="flex items-start gap-3">
                <Icon className="mt-0.5 size-6 shrink-0 text-accent" />
                <div className="min-w-0">
                  <h3 className="font-semibold group-hover:text-accent">{s.name}</h3>
                  <p className="mt-1 text-sm text-muted">{s.description}</p>
                  <p className="mt-3 text-xs text-muted">
                    {gs.length} manuals · {n} procedures
                  </p>
                </div>
              </div>
            </Link>
          );
        })}
      </section>

      <section className="mt-8 rounded-xl border border-line bg-panel p-5 text-sm text-muted">
        <h2 className="mb-2 font-semibold text-fg">About the sources</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            The <b className="text-fg">2006–2007</b> source has 58 manuals. The <b className="text-fg">2008–2009</b>{" "}
            source only has 21 (brakes, suspension, axles, drivetrain, fuel/emissions and a few electrical systems).
            Where a 2008–2009 manual doesn&apos;t exist, the 2006–2007 procedure is shown with a notice.
          </li>
          <li>
            Most procedures are the same in both years. Where the wording differs, the procedure is flagged and you
            can compare the two side by side. It&apos;s up to you to decide whether the difference matters for the car
            on the lift.
          </li>
          {dead.length > 0 && (
            <li>
              Missing from the source site (dead links): {dead.map((m) => m!.title).join(", ")}. This includes the
              transmission removal and power plant frame (PPF) removal notes that other procedures reference.
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <span className="rounded-lg border border-line bg-panel-2 px-3 py-1.5">
      <b className="font-semibold">{value}</b> <span className="text-muted">{label}</span>
    </span>
  );
}
