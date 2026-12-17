/** Normaliza para búsquedas: sin tildes, minúsculas, espacios simples. */
export function normalize(s: string): string {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function searchKey(lastName: string, firstName: string): string {
  return normalize(`${lastName} ${firstName}`);
}

/** Capitaliza nombres respetando partículas comunes. */
export function titleCase(s: string): string {
  const small = new Set(["de", "del", "la", "las", "los", "y", "da", "di", "van", "von"]);
  return (s || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .split(" ")
    .map((w, i) =>
      i > 0 && small.has(w)
        ? w
        : w
            .split("-")
            .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
            .join("-"),
    )
    .join(" ");
}

export function cleanName(s: unknown, max = 80): string {
  return String(s ?? "")
    .replace(/[\u0000-\u001f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Normaliza un teléfono argentino a formato internacional para wa.me (sólo dígitos). */
export function toWhatsAppNumber(raw: string): string {
  let d = (raw || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("54")) {
    let rest = d.slice(2);
    if (!rest.startsWith("9")) {
      rest = rest.replace(/^0/, "");
      rest = removeLocal15(rest);
      return "549" + rest;
    }
    rest = rest.slice(1).replace(/^0/, "");
    return "549" + removeLocal15(rest);
  }
  d = d.replace(/^0/, "");
  d = removeLocal15(d);
  return "549" + d;
}

function removeLocal15(n: string): string {
  // Formato local: código de área (2-4 dígitos) + 15 + número. Ej: 291 15 4123456
  if (n.length === 12) {
    for (const len of [2, 3, 4]) {
      if (n.slice(len, len + 2) === "15") return n.slice(0, len) + n.slice(len + 2);
    }
  }
  return n;
}
