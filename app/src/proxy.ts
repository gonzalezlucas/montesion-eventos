import { NextResponse, type NextRequest } from "next/server";

// Expone la ruta actual a los layouts del servidor (para redirecciones).
export function proxy(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-pathname", req.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/|api/|favicon|icon-|apple-touch|logo.png|sw.js|manifest).*)"],
};
