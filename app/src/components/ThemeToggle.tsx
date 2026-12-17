"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export const THEME_KEY = "ms-theme";

/** Script que se ejecuta antes de pintar para evitar parpadeos. */
export const themeInitScript = `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

export function ThemeToggle({ className = "btn-ghost btn-sm", withLabel = false }: { className?: string; withLabel?: boolean }) {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(THEME_KEY, next ? "dark" : "light");
    } catch {}
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute("content", next ? "#161514" : "#faf8f4");
    setDark(next);
  };
  return (
    <button type="button" className={className} onClick={toggle} aria-label={dark ? "Usar tema claro" : "Usar tema oscuro"} title={dark ? "Tema claro" : "Tema oscuro"}>
      {dark ? <Sun className="size-[18px]" strokeWidth={1.7} /> : <Moon className="size-[18px]" strokeWidth={1.7} />}
      {withLabel && <span>{dark ? "Tema claro" : "Tema oscuro"}</span>}
    </button>
  );
}
