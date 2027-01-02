"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Bell, CheckCheck, Music2, Trophy, X, Zap } from "lucide-react";
import "./notifications.css";
type Item = {
  id: string;
  at: number;
  title: string;
  detail: string;
  href: string;
  xp: number;
  unread: boolean;
};
function toastKey(scope: string, i: Item) {
  return "odd:toast:" + scope + ":" + i.id + ":" + i.at;
}
type Data = { scope: string; items: Item[]; xp: number; unread: number };
const Inbox = createContext<{
  data: Data | null | undefined;
  failed: boolean;
  read: (ids: string[]) => Promise<boolean>;
  refresh: () => void;
}>({
  data: undefined,
  failed: false,
  read: async () => false,
  refresh: () => {},
});
export function Notifications({ children }: { children: ReactNode }) {
  const [data, set] = useState<Data | null>(),
    [queue, enqueue] = useState<Item[]>([]),
    [failed, fail] = useState(false);
  const scope = useRef(""),
    version = useRef(0),
    seen = useRef(new Set<string>());
  const refresh = useCallback(async () => {
    const id = ++version.current;
    const all = location.pathname === "/notifications";
    try {
      const res = await fetch("/api/notifications" + (all ? "?all=1" : ""), {
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw Error();
      const next: Data | null = await res.json();
      if (id !== version.current) return;
      if (scope.current !== (next?.scope ?? "")) {
        scope.current = next?.scope ?? "";
        enqueue([]);
        seen.current.clear();
      }
      set(next);
      fail(false);
      if (!next) {
        enqueue([]);
        return;
      }
      if (document.hidden) return;
      const fresh: Item[] = [];
      for (const item of next.items.slice().reverse()) {
        const key = toastKey(next.scope, item);
        if (!item.unread || seen.current.has(key)) continue;
        try {
          if (localStorage.getItem(key)) continue;
        } catch {}
        seen.current.add(key);
        fresh.push(item);
      }
      const pending = new Set(
        next.items.filter((i) => i.unread).map((i) => i.id),
      );
      enqueue((old) => [...old.filter((i) => pending.has(i.id)), ...fresh]);
    } catch {
      if (id === version.current) fail(true);
    }
  }, []);
  useEffect(() => {
    void refresh();
    const wake = () => {
      if (!document.hidden) void refresh();
    };
    const timer = setInterval(wake, 30000);
    window.addEventListener("focus", wake);
    window.addEventListener("online", wake);
    window.addEventListener("oddband-update", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      version.current++;
      clearInterval(timer);
      window.removeEventListener("focus", wake);
      window.removeEventListener("online", wake);
      window.removeEventListener("oddband-update", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [refresh]);
  const read = useCallback(async (ids: string[]) => {
    try {
      for (let i = 0; i < ids.length; i += 150) {
        const r = await fetch("/api/notifications", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ids: ids.slice(i, i + 150) }),
          keepalive: true,
        });
        if (!r.ok) throw Error();
      }
      version.current++;
      const done = new Set(ids);
      set((old) =>
        old
          ? {
              ...old,
              unread: Math.max(
                0,
                old.unread -
                  old.items.filter((i) => i.unread && done.has(i.id)).length,
              ),
              items: old.items.map((i) =>
                done.has(i.id) ? { ...i, unread: false } : i,
              ),
            }
          : old,
      );
      enqueue((old) => old.filter((i) => !done.has(i.id)));
      return true;
    } catch {
      fail(true);
      return false;
    }
  }, []);
  const current = queue[0];
  const box = useRef<HTMLDivElement>(null);
  const dismiss = useCallback(() => enqueue((q) => q.slice(1)), []);
  useEffect(() => {
    if (!current || !data?.scope) return;
    const el = box.current;
    try {
      el?.showPopover?.();
    } catch {}
    try {
      localStorage.setItem(toastKey(data.scope, current), "1");
    } catch {}
    let timer: ReturnType<typeof setTimeout> | undefined;
    const resume = () => {
      clearTimeout(timer);
      if (!document.hidden) timer = setTimeout(dismiss, 4500);
    };
    resume();
    document.addEventListener("visibilitychange", resume);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      clearTimeout(timer);
      try {
        el?.hidePopover?.();
      } catch {}
    };
  }, [current, dismiss, data?.scope]);
  return (
    <Inbox.Provider value={{ data, failed, read, refresh }}>
      {children}
      {current && (
        <div ref={box} popover="manual" className="oddNotice" role="status">
          <NoticeIcon item={current} />
          <div>
            <strong>{current.title}</strong>
            <span>{current.detail}</span>
          </div>
          {current.xp > 0 && <b>+{current.xp} XP</b>}
          <button aria-label="Dismiss notification" onClick={dismiss}>
            <X size={17} />
          </button>
        </div>
      )}
    </Inbox.Provider>
  );
}
function NoticeIcon({ item }: { item: Item }) {
  const Icon = item.id.startsWith("album:")
    ? Trophy
    : item.id.startsWith("complete:")
      ? Music2
      : Zap;
  return (
    <i className="noticeIcon">
      <Icon size={19} />
    </i>
  );
}
export function NotificationBell() {
  const { data } = useContext(Inbox);
  if (!data) return null;
  return (
    <a
      className="oddBell"
      aria-label={"Notifications, " + data.unread + " unread"}
      title="Notifications"
      href="/notifications"
    >
      <Bell size={20} />
      {data.unread > 0 && <b>{data.unread > 99 ? "99+" : data.unread}</b>}
    </a>
  );
}
export function NotificationList() {
  const { data, failed, read, refresh } = useContext(Inbox);
  const [unread, filter] = useState(false),
    [limit, more] = useState(40),
    [busy, wait] = useState(false);
  const rows = data?.items.filter((i) => !unread || i.unread) ?? [];
  return (
    <section className="oddInbox">
      <div className="noticeHead">
        <h1>Notifications</h1>
        {data && <a href="/artist">{data.xp} XP ↗</a>}
      </div>
      {failed && (
        <p role="alert">
          Couldn’t sync notifications. <button onClick={refresh}>Retry</button>
        </p>
      )}
      {data === null ? (
        <p>
          <a href="/">Sign in to see your notifications →</a>
        </p>
      ) : !data ? (
        !failed && <p>Loading notifications…</p>
      ) : (
        <>
          <div className="noticeTabs">
            <button aria-pressed={!unread} onClick={() => filter(false)}>
              All
            </button>
            <button aria-pressed={unread} onClick={() => filter(true)}>
              Unread · {data.unread}
            </button>
            {data.unread > 0 && (
              <button
                disabled={busy}
                onClick={async () => {
                  wait(true);
                  await read(
                    data.items.filter((i) => i.unread).map((i) => i.id),
                  );
                  wait(false);
                }}
              >
                <CheckCheck size={16} /> Mark all read
              </button>
            )}
          </div>
          {!rows.length && (
            <p>
              {unread
                ? "You’re all caught up."
                : "Your XP, finished songs and album features will appear here."}
            </p>
          )}
          {rows.slice(0, limit).map((i) => (
            <a
              key={i.id}
              className="noticeRow"
              data-new={i.unread}
              href={i.href}
              onClick={async (e) => {
                if (
                  !i.unread ||
                  e.metaKey ||
                  e.ctrlKey ||
                  e.shiftKey ||
                  e.altKey
                )
                  return;
                e.preventDefault();
                if (busy) return;
                wait(true);
                await read([i.id]);
                location.assign(i.href);
              }}
            >
              <NoticeIcon item={i} />
              <div>
                <strong>{i.title}</strong>
                <span>{i.detail}</span>
                <time dateTime={new Date(i.at).toISOString()}>
                  {new Date(i.at).toLocaleString(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </time>
              </div>
              {i.xp > 0 && <b>+{i.xp} XP</b>}
              {i.unread && <span className="noticeDot" aria-label="Unread" />}
            </a>
          ))}
          {rows.length > limit && (
            <button onClick={() => more((n) => n + 40)}>Show more</button>
          )}
        </>
      )}
    </section>
  );
}
