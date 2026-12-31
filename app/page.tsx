import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "../lib/auth";
import Landing from "./Landing";
import { songURL } from "./shared/bandClient";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const room = Array.isArray(params.band) ? params.band[0] : params.band;
  if (room) redirect(songURL(room));
  if (
    params.token === undefined &&
    (await auth.api.getSession({ headers: await headers() }))
  ) {
    redirect(params.bands !== undefined ? "/bands" : "/dashboard");
  }
  return <Landing />;
}
