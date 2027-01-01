import { daily } from "../../../lib/themes.mjs";
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json(daily(), { headers: { "Cache-Control": "no-store" } });
}
