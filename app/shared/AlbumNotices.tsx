"use client";
import { useState } from "react";
import { Trophy, X } from "lucide-react";
import { call, type Item } from "./bandClient";
export function AlbumNotices({ items }: { items: Item[] | null }) {
  const [seen, set] = useState<string[]>([]);
  const [error, fail] = useState(false);
  const wins = items?.filter((x) => x.award && !seen.includes(x.room)) ?? [];
  if (!wins.length) return null;
  async function ack(room: string) {
    try {
      await call("ack", { room });
      set((old) => [...old, room]);
      fail(false);
    } catch {
      fail(true);
    }
  }
  return (
    <div aria-live="polite">
      {wins.map((x) => (
        <div
          key={x.room}
          style={{
            background: "#342b20",
            color: "#ffd18c",
            padding: "15px 18px",
            borderRadius: 14,
            display: "flex",
            alignItems: "center",
            gap: 14,
            margin: "16px 0",
            overflowWrap: "anywhere",
          }}
        >
          <Trophy />
          <a
            style={{ flex: 1 }}
            href={"/discover?day=" + x.day + "#" + x.room}
            onClick={() => void ack(x.room)}
          >
            <b>{x.title} made the daily album!</b> Ranked #{x.place} · Listen to
            the album →
          </a>
          <button aria-label="Dismiss result" onClick={() => void ack(x.room)}>
            <X />
          </button>
        </div>
      ))}
      {error && <p role="alert">Couldn’t dismiss the result. Try again.</p>}
    </div>
  );
}
