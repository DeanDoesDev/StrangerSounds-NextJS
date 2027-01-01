"use client";
import { useState, useEffect, useRef } from "react";
import { authClient } from "./Login";
import { call, type Item } from "./bandClient";
export function useInbox() {
  const [history, list] = useState<Item[]>([]);
  const [session, setSession] = useState<{ user: { email: string } } | null>(
      null,
    ),
    [isPending, pending] = useState(true);
  useEffect(() => {
    let alive = true;
    authClient
      .getSession()
      .then((r) => {
        if (alive) setSession(r.data);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) pending(false);
      });
    return () => {
      alive = false;
    };
  }, []);
  const [alert, flash] = useState("");
  const member = session?.user.email;
  const unread = history.filter((item) => item.unread && item.finished === 4);
  const lastNotified = useRef(new Set<string>());
  useEffect(() => {
    if (!member) return;
    let alive = true;
    const refresh = async () => {
      try {
        const items = (await call("history")).history;
        if (!alive) return;
        list(items);
        for (const item of items.filter((x) => x.award)) {
          const key = "album:" + item.room;
          if (lastNotified.current.has(key)) continue;
          lastNotified.current.add(key);
          const body =
            item.title + " made the daily album at #" + item.place + "!";
          flash(body);
          if (
            document.hidden &&
            "Notification" in window &&
            Notification.permission === "granted"
          ) {
            const note = new Notification("StrangerSounds", { body, tag: key });
            note.onclick = () => {
              window.focus();
              location.assign("/discover?day=" + item.day + "#" + item.room);
            };
          }
        }
        for (const item of items.filter((x) => x.finished === 4 && x.unread)) {
          if (lastNotified.current.has(item.room)) continue;
          lastNotified.current.add(item.room);
          flash("Song " + item.room.slice(0, 6) + " is ready in My bands");
          if (
            document.hidden &&
            "Notification" in window &&
            Notification.permission === "granted"
          ) {
            const n = new Notification("StrangerSounds", {
              body: "Your four-part song is ready. Open My bands to listen.",
              tag: item.room,
            });
            n.onclick = () => window.focus();
          }
        }
      } catch {}
    };
    void refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [member]);
  useEffect(() => {
    if (alert) {
      const t = setTimeout(() => flash(""), 6500);
      return () => clearTimeout(t);
    }
  }, [alert]);

  return { member, isPending, alert, flash, unread: unread.length };
}
