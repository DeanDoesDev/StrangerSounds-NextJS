"use client";
import { useEffect, useState } from "react";
import { songs, studioURL, message } from "./songs";
export function CopySong({
  room,
  practice = false,
}: {
  room: string;
  practice?: boolean;
}) {
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  return (
    <>
      <button
        className="copy35"
        disabled={busy}
        title="Open a private copy in My songs. The band stays unchanged."
        onClick={async () => {
          set(true);
          fail("");
          try {
            const result = await songs(practice ? "practice" : "remix", {
              room,
            });
            location.assign(studioURL(result.id));
          } catch (e) {
            fail(message(e));
            set(false);
          }
        }}
      >
        {busy ? "Opening…" : practice ? "Practice privately" : "Remix in solo"}
      </button>
      {error && <small role="alert">{error}</small>}
    </>
  );
}
export function Monitor() {
  useEffect(() => {
    let sent = false;
    const log = (e: Event) => {
      if (sent || !/^\/[a-z-]{0,35}$/.test(location.pathname)) return;
      sent = true;
      void songs("incident", {
        body: e.type + " on " + location.pathname,
      }).catch(() => {});
    };
    window.addEventListener("error", log);
    window.addEventListener("unhandledrejection", log);
    return () => {
      window.removeEventListener("error", log);
      window.removeEventListener("unhandledrejection", log);
    };
  }, []);
  return null;
}
