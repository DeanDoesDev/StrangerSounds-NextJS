import type { Note } from "../store";
type Part = {
  swing?: number;
  volume?: number;
  reverb?: number;
  delay?: number;
  linked?: boolean;
  seat: number;
  done: boolean;
  preset: number;
  roundRobin?: boolean;
  notes: Note[];
};
export class RevisionConflict extends Error {}
export class TurnExpired extends Error {}
export type Band = {
  hint?: number | string;
  invite?: string;
  competition: boolean;
  cutoffPassed?: boolean;
  title?: string;
  day?: string;
  reveal?: boolean;
  credits: {
    seat: number;
    alias: string;
    avatar?: number | null;
    handle?: string | null;
  }[];
  theme: string | null;
  sounds: number[] | null;
  expiresAt: number | null;
  serverNow: number;
  deadline?: number;
  room: string;
  bars: number;
  genre: string;
  bpm: number;
  pool: boolean;
  parts: Part[];
  mine: number;
  locked: boolean;
  waiting: boolean;
  composing: boolean;
  lease: string;
  receipt?: string;
  rev: number;
  finished: number;
};
export type Item = {
  title?: string;
  day?: string;
  place?: number;
  award?: number;
  updated: number;
  joined: number;
  genre: string;
  bpm: number;
  unread: number;
  room: string;
  pool: number;
  seat: number;
  done: number;
  finished: number;
  players: number;
};
export async function call(action: string, fields: object = {}) {
  const response = await fetch("/api/bands", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...fields }),
    signal: AbortSignal.timeout(12000),
  });
  if (response.status === 401) throw new Error("Sign in to join.");
  if (!response.headers.get("content-type")?.includes("json"))
    throw new Error("Band service unavailable. Try again.");
  const data = (await response.json()) as Band & {
    error?: string;
    history: Item[];
    available?: boolean;
    subscribed?: boolean;
  };
  if (response.status === 409) throw new RevisionConflict(data.error);
  if (response.status === 410) throw new TurnExpired(data.error);
  if (data.expiresAt && data.serverNow)
    data.deadline = Date.now() + Math.max(0, data.expiresAt - data.serverNow);
  if (!response.ok) throw new Error(data.error || "Could not connect.");
  if (action === "submit") window.dispatchEvent(new Event("oddband-update"));
  return data;
}

export function songURL(room: string) {
  return "/multiplayer?band=" + encodeURIComponent(room);
}
