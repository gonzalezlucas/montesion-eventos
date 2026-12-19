import "server-only";
import PDFDocument from "pdfkit";
import { prisma } from "./db";
import { logoBuffer } from "./logo";
import { fmt, fmtDateTime } from "./tz";
import { sortSchedule, type ScheduleItemVM } from "./schedule";
import { getSettings } from "./settings";

const GOLD = "#B8925A";
const INK = "#333130";

export function scheduleDateLabel(d: Date) {
  // "19 de diciembre 2026", como lo escriben en los cronogramas en papel
  return fmt(d, "d 'de' MMMM yyyy");
}

export async function loadSchedule(eventId: string) {
  const e = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
  const startTime = fmt(e.startsAt, "HH:mm");
  const rows = await prisma.scheduleItem.findMany({ where: { eventId }, orderBy: { createdAt: "asc" } });
  const items: ScheduleItemVM[] = sortSchedule(
    rows.map((r) => ({
      id: r.id, time: r.time, title: r.title, notes: r.notes, done: r.done,
      doneAt: r.doneAt?.toISOString() ?? null, updatedBy: r.updatedBy, updatedAt: r.updatedAt.toISOString(),
    })),
    startTime,
  );
  return { event: e, startTime, items };
}

export async function scheduleState(eventId: string) {
  const { event, startTime, items } = await loadSchedule(eventId);
  const settings = await getSettings();
  return {
    serverTime: new Date().toISOString(),
    event: {
      id: event.id, title: event.title, startsAt: event.startsAt.toISOString(), startTime,
      dateLabel: scheduleDateLabel(event.startsAt), venue: settings.venueName,
    },
    items,
  };
}

/** PDF del cronograma, pensado para enviar al cliente o imprimir. */
export async function schedulePdf(eventId: string, withNotes: boolean): Promise<Buffer> {
  const { event, items } = await loadSchedule(eventId);
  const settings = await getSettings();
  const logo = await logoBuffer();
  const doc = new PDFDocument({
    size: "A4", margins: { top: 50, bottom: 50, left: 60, right: 60 }, bufferPages: true,
    info: { Title: `Cronograma - ${event.title}`, Author: settings.venueName },
  });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res) => doc.on("end", () => res(Buffer.concat(chunks))));
  const L = 60;
  const W = doc.page.width - 120;
  const bottom = () => doc.page.height - 70;

  doc.image(logo, L + W / 2 - 75, 40, { fit: [150, 60], align: "center" });
  doc.y = 116;
  doc.font("Helvetica").fontSize(10).fillColor(GOLD).text("C R O N O G R A M A", L, doc.y, { width: W, align: "center", characterSpacing: 1 });
  doc.moveDown(0.4);
  doc.font("Times-Bold").fontSize(24).fillColor(INK).text(event.title, L, doc.y, { width: W, align: "center" });
  doc.moveDown(0.2);
  doc.font("Helvetica").fontSize(11).fillColor("#7A6A55").text(scheduleDateLabel(event.startsAt), L, doc.y, { width: W, align: "center" });
  doc.moveDown(0.8);
  const ly = doc.y;
  doc.moveTo(L + W / 2 - 60, ly).lineTo(L + W / 2 + 60, ly).lineWidth(0.8).strokeColor(GOLD).stroke();
  doc.y = ly + 22;

  if (!items.length) {
    doc.font("Helvetica-Oblique").fontSize(11).fillColor("#888").text("El cronograma todavía no tiene momentos cargados.", L, doc.y, { width: W, align: "center" });
  }

  const timeW = 78;
  const textX = L + timeW + 26;
  const textW = W - timeW - 26;
  for (const it of items) {
    doc.font("Helvetica").fontSize(13);
    const titleH = doc.heightOfString(it.title, { width: textW });
    doc.font("Helvetica-Oblique").fontSize(10);
    const noteH = withNotes && it.notes ? doc.heightOfString(it.notes, { width: textW }) + 4 : 0;
    const h = Math.max(titleH + noteH, 18) + 14;
    if (doc.y + h > bottom()) doc.addPage();
    const y = doc.y;
    doc.font("Helvetica-Bold").fontSize(14).fillColor(GOLD).text(`${it.time} hs`, L, y, { width: timeW, align: "right" });
    // línea punteada y punto de la línea de tiempo
    doc.circle(L + timeW + 13, y + 7, 3).fill(GOLD);
    doc.font("Helvetica").fontSize(13).fillColor(INK).text(it.title, textX, y, { width: textW });
    if (noteH) doc.font("Helvetica-Oblique").fontSize(10).fillColor("#7A6A55").text(it.notes!, textX, doc.y + 3, { width: textW });
    const endY = y + h;
    doc.moveTo(textX, endY - 7).lineTo(L + W, endY - 7).lineWidth(0.4).dash(1.5, { space: 2.5 }).strokeColor("#D9CBB5").stroke().undash();
    doc.y = endY;
  }

  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(i);
    doc.font("Helvetica").fontSize(8).fillColor("#999")
      .text(`${settings.venueName} · Generado el ${fmtDateTime(new Date())}${range.count > 1 ? ` · Página ${i + 1} de ${range.count}` : ""}`, L, doc.page.height - 35, { width: W, align: "center", lineBreak: false });
  }
  doc.end();
  return done;
}
