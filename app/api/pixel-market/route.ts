import { connection } from "next/server";
import { loadPixelSnapshot } from "../../market/pixel-snapshot";

export async function GET() {
  await connection();
  return Response.json(await loadPixelSnapshot(), { headers: { "Cache-Control": "no-store" } });
}
