"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  const toggle = () => {
    const dark = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("mx5.theme", dark ? "dark" : "light");
  };
  return (
    <button
      onClick={toggle}
      aria-label="Toggle dark mode"
      className="grid size-10 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-fg"
    >
      <Sun className="hidden size-5 dark:block" />
      <Moon className="size-5 dark:hidden" />
    </button>
  );
}

/** Runs before paint so the saved theme doesn't flash. Dark is the default (shop lighting). */
export const themeScript = `try{if(localStorage.getItem("mx5.theme")==="light")document.documentElement.classList.remove("dark")}catch(e){}`;
