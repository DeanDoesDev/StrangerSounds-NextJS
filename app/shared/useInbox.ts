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
    let alive = true,
      version = 0;
    const refresh = async () => {
      const request = ++version;
      try {
        const items = (await call("history")).history;
        if (!alive || request !== version) return;
        list(items);
        function notify(key: string, body: string, url: string) {
          if (lastNotified.current.has(key)) return;
          lastNotified.current.add(key);
          try {
            const flag = "notified:" + member + ":" + key;
            if (sessionStorage.getItem(flag)) return;
            sessionStorage.setItem(flag, "1");
          } catch {}
          flash(body);
          try {
            if (
              !document.hidden ||
              !("Notification" in window) ||
              Notification.permission !== "granted"
            )
              return;
            const note = new Notification("StrangerSounds", { body, tag: key });
            note.onclick = () => {
              window.focus();
              location.assign(url);
            };
          } catch {
            /* Some browsers only support service worker notifications. */
          }
        }
        for (const item of items) {
          if (item.award)
            notify(
              "album:" + item.room,
              item.title + " made the daily album at #" + item.place + "!",
              "/discover?day=" + item.day + "#" + item.room,
            );
          if (item.finished === 4 && item.unread)
            notify(
              item.room,
              (item.title || "Your song") + " is ready in My bands",
              "/bands",
            );
        }
      } catch {}
    };
    void refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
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
