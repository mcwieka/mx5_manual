"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpen, Gauge, Menu, Rotate3d, X } from "lucide-react";
import type { Nav } from "@/lib/content";
import { cx } from "@/lib/format";
import { Sidebar } from "./Sidebar";
import { ThemeToggle } from "./ThemeToggle";
import { YearToggle } from "./YearToggle";

export function Shell({ nav, children }: { nav: Nav; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const wide = pathname.startsWith("/suspension");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- close the drawer after navigation
  useEffect(() => setOpen(false), [pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-3 px-3 sm:px-5">
          <button
            className={cx(
              "grid size-10 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-fg",
              !wide && "lg:hidden",
            )}
            onClick={() => setOpen((o) => !o)}
            aria-label={open ? "Close navigation" : "Open navigation"}
          >
            {open ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="grid size-9 place-items-center rounded-lg bg-accent text-sm font-bold text-accent-fg">NC</span>
            <span className="hidden leading-tight sm:block">
              MX-5 Shop Manual
              <span className="block text-xs font-normal text-muted">2006–2009 · NC chassis</span>
            </span>
          </Link>
          <nav className="ml-2 hidden items-center gap-1 md:flex">
            <HeaderLink href="/" active={pathname === "/"} icon={<BookOpen className="size-4" />}>
              Systems
            </HeaderLink>
            <HeaderLink href="/torque" active={pathname.startsWith("/torque")} icon={<Gauge className="size-4" />}>
              Torque specs
            </HeaderLink>
            <HeaderLink href="/suspension" active={pathname.startsWith("/suspension")} icon={<Rotate3d className="size-4" />}>
              Suspension
            </HeaderLink>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-xs text-muted xl:inline">Model-year source</span>
            <YearToggle size="sm" />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1600px] flex-1">
        <aside
          className={cx(
            "fixed inset-y-0 left-0 z-20 w-80 overflow-y-auto border-r border-line bg-bg pt-16 transition-transform",
            !wide && "lg:sticky lg:top-16 lg:z-0 lg:h-[calc(100dvh-4rem)] lg:translate-x-0 lg:pt-0",
            open ? "translate-x-0" : "-translate-x-full",
          )}
        >
          <div className="border-b border-line p-3 md:hidden">
            <Link href="/torque" className="flex items-center gap-2 rounded-lg px-3 py-2.5 font-medium hover:bg-panel-2">
              <Gauge className="size-4" /> Torque specs
            </Link>
            <Link href="/suspension" className="flex items-center gap-2 rounded-lg px-3 py-2.5 font-medium hover:bg-panel-2">
              <Rotate3d className="size-4" /> Suspension modeling
            </Link>
          </div>
          <Sidebar nav={nav} />
        </aside>
        {open && <div className={cx("fixed inset-0 z-10 bg-black/50", !wide && "lg:hidden")} onClick={() => setOpen(false)} />}
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10">{children}</main>
      </div>

      <footer className="border-t border-line px-5 py-6 text-xs leading-relaxed text-muted">
        <div className="mx-auto max-w-[1600px]">
          Source material: Mazda factory service information as printed by Mitchell Repair Information Company (©
          2005 Mitchell Repair Information Company, LLC; courtesy of Mazda Motor Corp.), mirrored from{" "}
          <a className="underline hover:text-fg" href="https://mellens.net/mazda/" rel="noopener">
            mellens.net
          </a>
          . Generated summaries and torque values read from diagrams are produced by AI and can be wrong: always verify
          against the factory page before relying on them. Not affiliated with Mazda.
        </div>
      </footer>
    </div>
  );
}

function HeaderLink({
  href,
  active,
  icon,
  children,
}: {
  href: string;
  active: boolean;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cx(
        "flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium",
        active ? "bg-panel-2 text-fg" : "text-muted hover:text-fg",
      )}
    >
      {icon}
      {children}
    </Link>
  );
}
