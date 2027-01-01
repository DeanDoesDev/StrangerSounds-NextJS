import { released } from "../../../lib/beta";
import { cover } from "./image";
export function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  const row = id && released(id);
  if (!row) return new Response(null, { status: 404 });
  return cover(row, id!);
}
