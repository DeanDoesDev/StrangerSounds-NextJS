import { mailEnabled } from "../../../lib/mail";
import { googleEnabled } from "../../../lib/auth";
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json({ google: googleEnabled, mail: mailEnabled });
}
