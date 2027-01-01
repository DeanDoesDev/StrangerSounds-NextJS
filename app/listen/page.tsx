import Listen from "./Listen";
import { released } from "../../lib/beta";
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const { id } = await searchParams;
  const row = typeof id === "string" && id && released(id);
  if (!row || !id) return { title: "StrangerSounds" };
  const artists = JSON.parse(row.credits)
    .map((c: { alias: string }) => c.alias)
    .join(" · ");
  const title = row.title + " — StrangerSounds",
    description = row.genre + " · " + row.bpm + " BPM · " + artists;
  const image = new URL(
    "/api/cover?id=" + encodeURIComponent(id),
    process.env.BETTER_AUTH_URL,
  ).href;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [{ url: image, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
export default Listen;
