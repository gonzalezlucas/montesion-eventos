import ExcelJS from "exceljs";
import { route } from "@/lib/api";
import { requireApiUser, MANAGERS } from "@/lib/auth";

export const GET = route(async () => {
  await requireApiUser(MANAGERS);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Invitados");
  ws.columns = [
    { header: "Apellido", key: "a", width: 24 },
    { header: "Nombre", key: "n", width: 24 },
    { header: "Mesa", key: "m", width: 10 },
  ];
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF333130" } }));
  ws.addRows([
    ["González", "Martín", 1],
    ["Fernández", "Lucía", 2],
  ]);
  const help = wb.addWorksheet("Instrucciones");
  help.getColumn(1).width = 90;
  [
    "Completá un invitado por fila en la hoja «Invitados».",
    "Columnas: Apellido, Nombre y Mesa (número). Si el evento no tiene mesas asignadas, dejá la columna Mesa vacía.",
    "Podés borrar las filas de ejemplo.",
  ].forEach((t) => help.addRow([t]));
  const buf = await wb.xlsx.writeBuffer();
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="Plantilla_invitados_Montesion.xlsx"',
    },
  });
});
