import { cx } from "@/lib/cx";

/** Firma del desarrollador. */
export function Credit({ className }: { className?: string }) {
  return (
    <p className={cx("text-[11px] text-muted", className)}>
      © {new Date().getFullYear()}{" "}
      <a href="https://wallnet.com.ar" target="_blank" rel="noopener" className="font-semibold tracking-wider hover:text-gold">WALLNET</a>
    </p>
  );
}
