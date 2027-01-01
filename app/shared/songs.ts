import type { Song } from "../store";
export type Entry = {
  id: string;
  title: string;
  rev: number;
  created: number;
  updated: number;
  bars: number;
  bpm: number;
};
export type Project = {
  source?: {
    credits?: { seat: number; alias: string }[];
    label: string;
    room?: string;
    kind: string;
  };
  id: string;
  title: string;
  rev: number;
  song: Song;
};
export class SongError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function songs<T = Pick<Project, "id" | "rev">>(
  action: string,
  body: object = {},
): Promise<T> {
  const response = await fetch("/api/songs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...body }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new SongError(
      data?.error || "Unable to reach My songs. Try again.",
      response.status,
    );
  return data;
}
export const studioURL = (id: string) => "/solo?song=" + encodeURIComponent(id);
export const message = (e: unknown) =>
  e instanceof SongError ? e.message : "Connection failed. Please try again.";
