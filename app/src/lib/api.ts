import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "./auth";

export function ok(data: unknown = { ok: true }, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

/** Envuelve un handler y traduce errores a respuestas JSON en español. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return fail(e.status, e.message);
      if (e instanceof ZodError) {
        const first = e.issues[0];
        return fail(400, first?.message || "Datos inválidos.");
      }
      console.error(e);
      return fail(500, "Ocurrió un error inesperado. Intentá nuevamente.");
    }
  };
}

export async function readJson(req: Request) {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "Solicitud inválida.");
  }
}

/** Rechaza solicitudes que modifican datos desde otro origen (CSRF). */
export function checkOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  try {
    if (new URL(origin).host !== host) throw new HttpError(403, "Origen no permitido.");
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(403, "Origen no permitido.");
  }
}

export type Ctx<P extends Record<string, string>> = { params: Promise<P> };

/** Igual que handle(), con verificación de origen. */
export function route<P extends Record<string, string>>(
  fn: (req: Request, ctx: Ctx<P>) => Promise<Response>,
) {
  return handle(async (req: Request, ctx: Ctx<P>) => {
    checkOrigin(req);
    return fn(req, ctx);
  });
}
