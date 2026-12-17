import { logoBuffer } from "@/lib/logo";

export async function GET() {
  const buf = await logoBuffer();
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=300" },
  });
}
