"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calculator, Rotate3d } from "lucide-react";
import { cx } from "@/lib/format";

const TABS = [
  { href: "/suspension", label: "3D kinematics", icon: Rotate3d },
  { href: "/suspension/calculator", label: "Rates & frequencies", icon: Calculator },
];

export function SuspensionTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Suspension tools" className="flex gap-1 border-b border-line">
      {TABS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium",
              active ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg",
            )}
          >
            <Icon className="size-4" /> {label}
          </Link>
        );
      })}
    </nav>
  );
}
