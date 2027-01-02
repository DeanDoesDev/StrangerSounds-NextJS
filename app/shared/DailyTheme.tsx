"use client";
import { localTime } from "./localTime";
import { useEffect, useState } from "react";
import { Sparkles, Timer } from "lucide-react";
import "./daily.css";
type Day = { theme: string; now: number; until: number };
export function DailyTheme({ compact = false }: { compact?: boolean }) {
  const [state, set] = useState<{
    theme: string;
    clock: string;
    until: number;
  }>();
  useEffect(() => {
    let alive = true,
      day: Day | undefined,
      offset = 0,
      loading = false,
      retryAt = 0;
    const abort = new AbortController();
    async function refresh() {
      if (loading || !alive) return;
      loading = true;
      try {
        const res = await fetch("/api/daily", {
          cache: "no-store",
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(8000)]),
        });
        if (!res.ok) throw Error();
        const next: Day = await res.json();
        if (!alive) return;
        offset = next.now - Date.now();
        day = next;
        tick();
      } catch {
        retryAt = Date.now() + 10000;
      } finally {
        loading = false;
      }
    }
    function tick() {
      const remaining = day
        ? Math.ceil((day.until - Date.now() - offset) / 1000)
        : 0;
      if (!day || remaining <= 0) {
        if (alive) set(undefined);
        if (Date.now() >= retryAt) void refresh();
        return;
      }
      const clock = [
        Math.floor(remaining / 3600),
        Math.floor(remaining / 60) % 60,
        remaining % 60,
      ]
        .map((n) => String(n).padStart(2, "0"))
        .join(":");
      set({ theme: day.theme, clock, until: day.until });
    }
    const focus = () => {
      if (!document.hidden) void refresh();
    };
    window.addEventListener("online", focus);
    void refresh();
    const id = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", focus);
    return () => {
      alive = false;
      clearInterval(id);
      window.removeEventListener("online", focus);
      abort.abort();
      document.removeEventListener("visibilitychange", focus);
    };
  }, []);
  if (compact)
    return state ? (
      <span className="soloTheme">
        <Sparkles size={15} /> Today’s theme · {state.theme}
      </span>
    ) : null;
  return (
    <div className="dailyPrompt">
      <span>
        <Sparkles size={17} />
        Daily theme
      </span>
      <strong>{state?.theme ?? "Loading today’s prompt…"}</strong>
      <div style={{ flexWrap: "wrap" }} title="Your local reset time">
        <Timer size={16} />
        Changes in <b role="timer">{state?.clock ?? "--:--:--"}</b>
        {state && <small>{localTime(state.until)}</small>}
      </div>
    </div>
  );
}
