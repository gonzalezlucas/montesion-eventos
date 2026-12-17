import "server-only";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { prisma } from "./db";
import { logoBuffer } from "./logo";
import { fmtDate, fmtLong, fmtTime, fmtDateTime } from "./tz";
import { EVENT_TYPES, EVENT_STATUS, SOURCES, DIETS, DIET_KEYS, dietText } from "./labels";

export const EXPORT_KINDS = {
  all: "Listado completo de invitados",
  alpha: "Listado por orden alfabético",
  tables: "Listado por mesas",
  present: "Invitados presentes",
  absent: "Invitados ausentes",
  vendors: "Proveedores externos",
  diets: "Alimentación especial",
  report: "Informe final del evento",
} as const;
export type ExportKind = keyof typeof EXPORT_KINDS;

type Section = { title?: string; columns: { header: string; width: number }[]; rows: (string | number)[][] };

const GOLD = "#B8925A";
const INK = "#333130";

async function load(eventId: string) {
  const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
  const guests = await prisma.guest.findMany({
    where: { eventId },
    include: { table: true, checkedInBy: { select: { name: true } } },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
  const vendors = await prisma.vendor.findMany({
    where: { eventId },
    include: { checkedInBy: { select: { name: true } } },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
  const tables = await prisma.eventTable.findMany({ where: { eventId }, orderBy: { number: "asc" } });
  return { event, guests, vendors, tables };
}

export async function buildSections(eventId: string, kind: ExportKind) {
  const { event, guests, vendors, tables } = await load(eventId);
  const T = event.hasTables;
  const tableName = (g: (typeof guests)[number]) => (g.table ? g.table.name || `Mesa ${g.table.number}` : T ? "Sin mesa" : "");
  const status = (d: Date | null) => (d ? `Presente ${fmtTime(d)}` : "Pendiente");
  const sections: Section[] = [];
  const summary: [string, string | number][] = [];

  const guestCols = (extra: boolean) => [
    { header: "Apellido", width: 22 },
    { header: "Nombre", width: 22 },
    ...(T ? [{ header: "Mesa", width: 14 }] : []),
    ...(extra ? [{ header: "Asistencia", width: 18 }, { header: "Origen", width: 14 }] : []),
  ];
  const guestRow = (g: (typeof guests)[number], extra: boolean) => [
    g.lastName,
    g.firstName,
    ...(T ? [tableName(g)] : []),
    ...(extra ? [status(g.checkedInAt), SOURCES[g.source]] : []),
  ];
  const byTable = () => {
    const groups = new Map<string, typeof guests>();
    for (const t of tables) groups.set(t.id, []);
    groups.set("none", []);
    for (const g of guests) groups.get(g.tableId ?? "none")!.push(g);
    const out: Section[] = [];
    for (const t of tables) {
      const gs = groups.get(t.id)!;
      if (!gs.length) continue;
      const cap = t.capacity ?? event.tableCapacity;
      out.push({
        title: `${t.name || `Mesa ${t.number}`} · ${gs.length}${cap ? ` / ${cap}` : ""} invitados`,
        columns: [{ header: "Apellido", width: 24 }, { header: "Nombre", width: 24 }, { header: "Asistencia", width: 18 }],
        rows: gs.map((g) => [g.lastName, g.firstName, status(g.checkedInAt)]),
      });
    }
    const none = groups.get("none")!;
    if (none.length)
      out.push({
        title: `Sin mesa asignada · ${none.length} invitados`,
        columns: [{ header: "Apellido", width: 24 }, { header: "Nombre", width: 24 }, { header: "Asistencia", width: 18 }],
        rows: none.map((g) => [g.lastName, g.firstName, status(g.checkedInAt)]),
      });
    return out;
  };
  const vendorSection = (): Section => ({
    title: `Proveedores externos · ${vendors.length}`,
    columns: [
      { header: "Apellido", width: 18 }, { header: "Nombre", width: 18 }, { header: "Función", width: 16 },
      { header: "Celular", width: 16 }, { header: "Ingreso", width: 14 }, { header: "Observaciones", width: 28 },
    ],
    rows: vendors.map((v) => [v.lastName, v.firstName, v.role, v.phone || "", v.checkedInAt ? fmtTime(v.checkedInAt) : "Pendiente", v.notes || ""]),
  });

  const present = guests.filter((g) => g.checkedInAt);
  const absent = guests.filter((g) => !g.checkedInAt);

  switch (kind) {
    case "all":
      sections.push({ columns: guestCols(true), rows: guests.map((g) => guestRow(g, true)) });
      summary.push(["Invitados", guests.length]);
      break;
    case "alpha":
      sections.push({ columns: guestCols(false), rows: guests.map((g) => guestRow(g, false)) });
      summary.push(["Invitados", guests.length]);
      break;
    case "tables":
      if (T) sections.push(...byTable());
      else sections.push({ columns: guestCols(false), rows: guests.map((g) => guestRow(g, false)) });
      break;
    case "present":
      sections.push({
        columns: [...guestCols(false), { header: "Hora de ingreso", width: 16 }, { header: "Registrado por", width: 18 }],
        rows: present.map((g) => [...guestRow(g, false), fmtTime(g.checkedInAt), g.checkedInBy?.name || ""]),
      });
      summary.push(["Presentes", present.length]);
      break;
    case "absent":
      sections.push({ columns: guestCols(false), rows: absent.map((g) => guestRow(g, false)) });
      summary.push(["Ausentes", absent.length]);
      break;
    case "vendors":
      sections.push(vendorSection());
      break;
    case "diets": {
      const dg = guests.filter((g) => g.dietTypes.length);
      summary.push(["Respuesta del cliente", event.hasSpecialDiets == null ? "Sin responder" : event.hasSpecialDiets ? "Sí" : "No"]);
      summary.push(["Invitados con alimentación especial", dg.length]);
      for (const k of DIET_KEYS) {
        const n = dg.filter((g) => g.dietTypes.includes(k)).length;
        if (n) summary.push([DIETS[k], n]);
      }
      const cols = [{ header: "Apellido", width: 22 }, { header: "Nombre", width: 22 }, { header: "Alimentación", width: 26 }, { header: "Aclaración", width: 32 }];
      const row = (g: (typeof guests)[number]) => [g.lastName, g.firstName, dietText(g.dietTypes), g.dietNotes || ""];
      if (T) {
        const order = new Map(tables.map((t, i) => [t.id, i]));
        const groups = new Map<string, typeof dg>();
        for (const g of [...dg].sort((a, b) => (order.get(a.tableId ?? "") ?? 1e9) - (order.get(b.tableId ?? "") ?? 1e9))) {
          const k = tableName(g);
          groups.set(k, [...(groups.get(k) ?? []), g]);
        }
        for (const [name, gs] of groups) sections.push({ title: `${name} · ${gs.length}`, columns: cols, rows: gs.map(row) });
      } else sections.push({ columns: cols, rows: dg.map(row) });
      break;
    }
    case "report": {
      const pct = guests.length ? Math.round((present.length / guests.length) * 100) : 0;
      summary.push(
        ["Tipo de evento", EVENT_TYPES[event.type]],
        ["Fecha", `${fmtDate(event.startsAt)} ${fmtTime(event.startsAt)} h`],
        ["Estado", EVENT_STATUS[event.status]],
        ["Contacto", `${event.contactName} · ${event.contactPhone}`],
        ["Invitados registrados", guests.length],
        ["Presentes", present.length],
        ["Ausentes", absent.length],
        ["Porcentaje de asistencia", `${pct}%`],
        ["Proveedores", `${vendors.length} (${vendors.filter((v) => v.checkedInAt).length} ingresaron)`],
      );
      if (T) summary.push(["Mesas", tables.length]);
      if (T) sections.push(...byTable());
      else sections.push({ title: "Invitados", columns: guestCols(true), rows: guests.map((g) => guestRow(g, true)) });
      if (vendors.length) sections.push(vendorSection());
      break;
    }
  }
  return { event, sections, summary, title: EXPORT_KINDS[kind] };
}

export async function toXlsx(eventId: string, kind: ExportKind): Promise<Buffer> {
  const { event, sections, summary, title } = await buildSections(eventId, kind);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Montesion Eventos";
  const ws = wb.addWorksheet(title.slice(0, 31), { pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  const logo = wb.addImage({ buffer: (await logoBuffer()) as unknown as ExcelJS.Buffer, extension: "png" });
  ws.addImage(logo, { tl: { col: 0, row: 0 }, ext: { width: 150, height: 60 } });
  const width = Math.max(3, ...sections.map((s) => s.columns.length));
  ws.columns = Array.from({ length: width }, (_, i) => ({ width: Math.max(...sections.map((s) => s.columns[i]?.width ?? 12)) }));
  let r = 5;
  ws.getCell(r, 1).value = title;
  ws.getCell(r, 1).font = { size: 14, bold: true, color: { argb: "FF333130" } };
  r++;
  ws.getCell(r, 1).value = `${event.title} · ${fmtLong(event.startsAt)}`;
  ws.getCell(r, 1).font = { size: 11, color: { argb: "FF7A6A55" } };
  r += 2;
  for (const [k, v] of summary) {
    ws.getCell(r, 1).value = k;
    ws.getCell(r, 1).font = { bold: true };
    ws.getCell(r, 2).value = v;
    r++;
  }
  if (summary.length) r++;
  for (const s of sections) {
    if (s.title) {
      ws.getCell(r, 1).value = s.title;
      ws.getCell(r, 1).font = { bold: true, size: 12, color: { argb: "FFB8925A" } };
      r++;
    }
    s.columns.forEach((c, i) => {
      const cell = ws.getCell(r, i + 1);
      cell.value = c.header;
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF333130" } };
    });
    r++;
    for (const row of s.rows) {
      row.forEach((v, i) => (ws.getCell(r, i + 1).value = v));
      r++;
    }
    if (!s.rows.length) (ws.getCell(r, 1).value = "Sin registros"), r++;
    r++;
  }
  ws.getCell(r + 1, 1).value = `Generado el ${fmtDateTime(new Date())}`;
  ws.getCell(r + 1, 1).font = { size: 9, color: { argb: "FF999999" } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function toPdf(eventId: string, kind: ExportKind): Promise<Buffer> {
  const { event, sections, summary, title } = await buildSections(eventId, kind);
  const logo = await logoBuffer();
  const doc = new PDFDocument({ size: "A4", margins: { top: 40, bottom: 50, left: 45, right: 45 }, bufferPages: true, info: { Title: `${title} - ${event.title}`, Author: "Montesion Eventos" } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res) => doc.on("end", () => res(Buffer.concat(chunks))));
  const W = doc.page.width - 90;
  const bottom = () => doc.page.height - 60;

  doc.image(logo, 45, 36, { fit: [140, 56] });
  doc.font("Helvetica-Bold").fontSize(15).fillColor(INK).text(title, 200, 44, { width: W - 155, align: "right" });
  doc.font("Helvetica").fontSize(10).fillColor("#7A6A55").text(event.title, 200, doc.y + 2, { width: W - 155, align: "right" });
  doc.text(fmtLong(event.startsAt), 200, doc.y, { width: W - 155, align: "right" });
  doc.moveTo(45, 104).lineTo(45 + W, 104).lineWidth(0.8).strokeColor(GOLD).stroke();
  doc.y = 116;

  if (summary.length) {
    for (const [k, v] of summary) {
      const y = doc.y;
      doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text(k, 45, y, { width: 170 });
      doc.font("Helvetica").text(String(v), 220, y, { width: W - 175 });
      doc.moveDown(0.25);
    }
    doc.moveDown(0.8);
  }

  for (const s of sections) {
    const total = s.columns.reduce((a, c) => a + c.width, 0);
    const widths = s.columns.map((c) => (c.width / total) * W);
    const header = () => {
      const y = doc.y;
      doc.rect(45, y, W, 18).fill("#333130");
      let x = 45;
      doc.font("Helvetica-Bold").fontSize(9).fillColor("#FFFFFF");
      s.columns.forEach((c, i) => {
        doc.text(c.header, x + 5, y + 5, { width: widths[i] - 10, lineBreak: false, ellipsis: true });
        x += widths[i];
      });
      doc.y = y + 20;
    };
    if (doc.y > bottom() - 60) doc.addPage();
    if (s.title) {
      doc.font("Helvetica-Bold").fontSize(11).fillColor(GOLD).text(s.title, 45, doc.y);
      doc.moveDown(0.3);
    }
    header();
    s.rows.forEach((row, idx) => {
      if (doc.y > bottom()) {
        doc.addPage();
        header();
      }
      const y = doc.y;
      if (idx % 2 === 1) doc.rect(45, y - 2, W, 16).fill("#F7F3EC");
      let x = 45;
      doc.font("Helvetica").fontSize(9).fillColor(INK);
      row.forEach((v, i) => {
        doc.text(String(v ?? ""), x + 5, y + 2, { width: widths[i] - 10, lineBreak: false, ellipsis: true });
        x += widths[i];
      });
      doc.y = y + 16;
    });
    if (!s.rows.length) doc.font("Helvetica-Oblique").fontSize(9).fillColor("#888").text("Sin registros", 50, doc.y + 2);
    doc.moveDown(1);
  }

  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(i);
    doc.font("Helvetica").fontSize(8).fillColor("#999")
      .text(`Montesion Eventos · Generado el ${fmtDateTime(new Date())} · Página ${i + 1} de ${range.count}`, 45, doc.page.height - 35, { width: W, align: "center", lineBreak: false });
  }
  doc.end();
  return done;
}
