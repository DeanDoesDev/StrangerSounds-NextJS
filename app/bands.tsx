"use client";
import { Welcome, Login, Tutorial, Report, authClient } from "./Welcome";
import { useState, useEffect, useRef } from "react";
import {
  Users,
  Link2,
  ArrowLeft,
  Check,
  Radio,
  Lock,
  ChevronRight,
  X,
  Shuffle,
} from "lucide-react";
import {
  useStudio,
  current,
  initial,
  names,
  colors,
  Song,
  Note,
} from "./store";
type Part = { seat: number; done: boolean; preset: number; notes: Note[] };
type Band = {
  room: string;
  pool: boolean;
  parts: Part[];
  mine: number;
  locked: boolean;
  waiting: boolean;
  composing: boolean;
  lease: string;
  rev: number;
  finished: number;
};
type Item = {
  unread: number;
  room: string;
  pool: number;
  seat: number;
  done: number;
  finished: number;
  players: number;
};
async function call(action: string, fields: object = {}) {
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
  if (!response.ok) throw new Error(data.error || "Could not connect.");
  return data;
}
function partAt(i: number) {
  const t = current().tracks[i];
  return { notes: t.notes, preset: t.preset };
}
function reset(song: Song) {
  useStudio.setState({ song, back: [], forward: [] });
}
export function useBand(select: (i: number) => void, halt: () => void) {
  const [band, setBand] = useState<Band | null>(null),
    [dialog, show] = useState(false),
    [history, list] = useState<Item[]>([]);
  const [error, report] = useState(""),
    [loading, busy] = useState(false),
    [status, statusSet] = useState(""),
    [invite, setInvite] = useState(""),
    [copied, notify] = useState(false);
  const active = useRef<Band | null>(null),
    solo = useRef(initial),
    inFlight = useRef(false),
    last = useRef(""),
    renew = useRef(0);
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
  const [home, setHome] = useState(true),
    [login, setLogin] = useState(0),
    [lesson, teach] = useState(false),
    [flag, flagging] = useState(false);
  const [alert, flash] = useState(""),
    [permission, permissions] = useState("");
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
  useEffect(() => {
    if ("Notification" in window) permissions(Notification.permission);
  }, []);
  const activity = useRef(0);
  useEffect(() => {
    function touch() {
      activity.current = Date.now();
    }
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    return () => {
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
    };
  }, []);
  const [confirm, ask] = useState("");
  function receive(b: Band, enter = false) {
    const prev = active.current;
    const song = structuredClone(enter ? initial : current());
    song.bars = 4;
    song.bpm = 120;
    const merge = (s: Song) => {
      s.tracks.forEach((t, i) => {
        if (!enter && b.mine === i && !b.locked) return;
        const p = b.parts.find((p) => p.seat === i);
        t.notes = p?.notes ?? [];
        t.preset = p?.preset ?? 0;
      });
      return s;
    };
    if (enter) {
      halt();
      solo.current = current();
      active.current = b;
      reset(merge(song));
      select(Math.max(b.mine, 0));
      last.current = JSON.stringify(partAt(Math.max(0, b.mine)));
      window.history.replaceState(null, "", "?band=" + b.room);
      activity.current = Date.now();
      renew.current = 0;
    } else if (
      JSON.stringify(prev?.parts) !== JSON.stringify(b.parts) ||
      prev?.locked !== b.locked
    ) {
      useStudio.setState((s) => ({
        song: merge(song),
        back: b.locked ? [] : s.back.map((x) => merge(structuredClone(x))),
        forward: b.locked
          ? []
          : s.forward.map((x) => merge(structuredClone(x))),
      }));
    }
    active.current = b;
    setBand(b);
  }
  function exit() {
    setLink("");
    halt();
    active.current = null;
    setBand(null);
    reset(solo.current);
    select(0);
    report("");
    ask("");
    setInvite("");
    notify(false);
    window.history.replaceState(null, "", location.pathname);
  }
  const [sub, setSub] = useState<boolean | null>(null);
  async function subscribe(on?: boolean) {
    try {
      const r = await call("subscription", { on });
      setSub(r.available ? !!r.subscribed : null);
    } catch {
      report("Could not update email alerts.");
    }
  }
  async function lobby() {
    if (!member) {
      setLogin(2);
      return;
    }
    void subscribe();
    show(true);
    report("");
    busy(true);
    try {
      list((await call("history")).history);
    } catch (e) {
      report((e as Error).message);
    } finally {
      busy(false);
    }
  }
  const linked = useRef(false);
  useEffect(() => {
    if (isPending || linked.current) return;
    linked.current = true;
    const params = new URLSearchParams(location.search);
    if (params.has("token")) {
      setLogin(1);
      return;
    }
    const token = params.get("band");
    if (token) setInvite(token);
    if (token || params.has("bands")) void lobby();
  }, [isPending]);
  async function open(action: string, room?: string) {
    busy(true);
    report("");
    try {
      receive(await call(action, { room }), true);
      setHome(false);
      flash("");
      show(false);
      setInvite("");
      statusSet("Connected");
    } catch (e) {
      report((e as Error).message);
    } finally {
      busy(false);
    }
  }
  async function sync(action = "auto") {
    const b = active.current;
    if (!b || inFlight.current) return;
    inFlight.current = true;
    const part = partAt(Math.max(b.mine, 0)),
      snapshot = JSON.stringify(part);
    const dirty = !b.locked && snapshot !== last.current;
    if (action === "auto")
      action = dirty
        ? "save"
        : !b.locked &&
            activity.current > renew.current &&
            Date.now() - renew.current > 60000
          ? "renew"
          : "read";
    const leaving = action === "exit";
    if (leaving) action = dirty ? "save" : "read";
    if (action === "save") statusSet("Saving…");
    try {
      const next = await call(action, {
        room: b.room,
        lease: b.lease,
        rev: b.rev,
        part: action === "submit" || action === "save" ? part : undefined,
      });
      if (active.current !== b) return;
      if (action === "leave" || leaving) {
        exit();
        return;
      }
      if (
        !b.locked &&
        (next.lease !== b.lease ||
          (!next.locked && next.rev !== b.rev + (action === "save" ? 1 : 0)))
      )
        throw new Error("Seat changed. Return to solo and reopen the band.");
      if (action !== "read") renew.current = Date.now();
      if (action === "save" || action === "submit") last.current = snapshot;
      if (!b.locked && next.locked) halt();
      receive(next);
      report("");
      statusSet(
        !next.locked && JSON.stringify(partAt(next.mine)) !== last.current
          ? "Unsaved edits"
          : "Connected",
      );
    } catch (e) {
      report((e as Error).message);
      statusSet("Offline");
    } finally {
      inFlight.current = false;
      busy(false);
      ask("");
    }
  }
  useEffect(() => {
    if (!band || band.finished === 4) return;
    let scheduled: ReturnType<typeof setTimeout>;
    const unsubscribe = useStudio.subscribe(() => {
      if (
        !band.locked &&
        active.current?.room === band.room &&
        JSON.stringify(partAt(band.mine)) !== last.current
      ) {
        statusSet("Unsaved edits");
        clearTimeout(scheduled);
        scheduled = setTimeout(() => {
          if (!loading) void sync();
        }, 650);
      }
    });
    const guard = (e: BeforeUnloadEvent) => {
      if (
        !band.locked &&
        active.current?.room === band.room &&
        JSON.stringify(partAt(band.mine)) !== last.current
      ) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", guard);
    const timer = setInterval(
      () => {
        if (!document.hidden && !loading) void sync();
      },
      band.locked ? 20000 : 12000,
    );
    return () => {
      clearTimeout(scheduled);
      clearInterval(timer);
      unsubscribe();
      window.removeEventListener("beforeunload", guard);
    };
  }, [band, loading]);
  async function control(action: string) {
    busy(true);
    while (inFlight.current) await new Promise((r) => setTimeout(r, 60));
    await sync(action);
  }
  const [link, setLink] = useState("");
  const panel = band ? (
    <div className="bandbar">
      <button
        disabled={loading}
        onClick={() => (error ? ask("discard") : control("exit"))}
      >
        <ArrowLeft />
        Solo
      </button>
      <strong>
        <Radio />
        {band.finished === 4
          ? "Song complete"
          : band.locked
            ? "Song in progress"
            : "Turn " + (band.finished + 1) + " of 4"}{" "}
        · {band.room.slice(0, 6)}
      </strong>
      <div className="seats">
        {names.map((name, i) => {
          const p = band.parts.find((x) => x.seat === i);
          return (
            <button
              key={name}
              style={{ color: p ? colors[i] : "#90939d" }}
              onClick={() => select(i)}
            >
              {p?.done ? <Check /> : p ? "●" : "○"} {name}
              {band.mine === i ? " (you)" : ""}
            </button>
          );
        })}
      </div>
      <small>
        {band.finished}/4 locked ·{" "}
        {band.locked && band.finished < 4
          ? band.composing
            ? "Composing"
            : "Awaiting next player"
          : status}
      </small>
      {band.finished === 4 && (
        <button
          title="Copy finished song link"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(location.href);
              notify(true);
              setTimeout(() => notify(false), 2000);
            } catch {
              setLink(location.href);
            }
          }}
        >
          <Link2 />
          {copied ? "Copied" : "Song link"}
        </button>
      )}
      {!band.locked && (
        <>
          <button disabled={loading} onClick={() => ask("leave")}>
            Leave
          </button>
          <button
            className="gold"
            disabled={loading || !current().tracks[band.mine].notes.length}
            onClick={() => ask("submit")}
          >
            Submit {names[band.mine]}
          </button>
        </>
      )}
      {band.locked && band.finished < 4 && !band.waiting && (
        <button
          className="gold"
          disabled={loading}
          onClick={async () => {
            exit();
            await lobby();
          }}
        >
          My bands
        </button>
      )}
      {band.parts.some((p) => p.done && p.seat !== band.mine) && (
        <button onClick={() => flagging(true)}>Report</button>
      )}
      {error && <p>{error}</p>}
      {link && (
        <input readOnly value={link} onFocus={(e) => e.target.select()} />
      )}
    </div>
  ) : (
    <div className="bandbar">
      <strong>
        <AudioMark /> Solo studio
      </strong>
      <button
        onClick={() => {
          halt();
          setHome(true);
        }}
      >
        Home
      </button>
      <button
        onClick={() => {
          halt();
          teach(true);
        }}
      >
        Tutorial
      </button>
      <button className="gold" onClick={lobby}>
        <Users />
        Play with others
      </button>
    </div>
  );
  const modal =
    dialog || confirm ? (
      <div
        className="veil"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget && !loading) {
            show(false);
            ask("");
          }
        }}
      >
        <div className="lobby" role="dialog" aria-label="Bands">
          <button
            className="close"
            disabled={loading}
            onClick={() => {
              show(false);
              ask("");
            }}
          >
            <X />
          </button>
          {dialog ? (
            <>
              <h2>Play with others</h2>
              <p>
                Four players take turns building one song. Listen to the parts
                already locked in, then add your instrument. Later parts stay
                hidden until all four are in.
              </p>
              {invite && (
                <button
                  className="gold"
                  disabled={loading}
                  onClick={() => open("read", invite)}
                >
                  Open song · {invite.slice(0, 6)}
                  <ChevronRight />
                </button>
              )}
              <div className="choices">
                <button
                  className="gold"
                  disabled={loading}
                  onClick={() => open("match")}
                >
                  <Shuffle />
                  {history.some((h) => !h.done && h.pool)
                    ? "Resume my turn"
                    : "Find a song"}
                </button>
              </div>
              <p>
                Four bars · 120 BPM · Random instrument. Your draft is private
                and expires after 15 minutes of inactivity. Submitting passes
                the song on permanently.
              </p>
              {sub !== null && (
                <button onClick={() => subscribe(!sub)}>
                  {sub
                    ? "Stop completion emails"
                    : "Email me when a song is finished"}
                </button>
              )}
              {permission === "default" && (
                <button
                  onClick={async () => {
                    try {
                      permissions(await Notification.requestPermission());
                    } catch {
                      permissions("denied");
                    }
                  }}
                >
                  Enable browser alerts while open
                </button>
              )}
              <small>
                {permission === "granted"
                  ? "Browser alerts on while open. "
                  : ""}
                Finished songs appear in My bands.
              </small>
              <h3>
                My bands {unread.length > 0 && " · " + unread.length + " new"}
              </h3>
              {error && <p className="warn">{error}</p>}
              {loading ? (
                <p>Connecting…</p>
              ) : !history.length && !error ? (
                <p>Your bands and finished songs will appear here.</p>
              ) : (
                history.map((h) => (
                  <button
                    className="history"
                    key={h.room}
                    disabled={loading}
                    onClick={() => open("read", h.room)}
                  >
                    <span style={{ color: colors[h.seat] }}>
                      {names[h.seat]}
                    </span>
                    {h.room.slice(0, 6)} · {h.finished}/4
                    <small>
                      {h.finished === 4
                        ? h.unread
                          ? "New · Play"
                          : "Play song"
                        : h.done
                          ? h.players > h.finished
                            ? "Composing"
                            : "Waiting"
                          : "Resume"}
                    </small>
                    <ChevronRight />
                  </button>
                ))
              )}
            </>
          ) : (
            <>
              <h2>
                {confirm === "discard"
                  ? "Exit without syncing?"
                  : confirm === "submit"
                    ? "Lock your track?"
                    : "Release your seat?"}
              </h2>
              <p>
                {confirm === "discard"
                  ? "Any unsaved edits will be lost. Close this dialog to keep retrying."
                  : confirm === "submit"
                    ? "You can’t edit your part after submission. Come back to My bands to hear the finished song."
                    : "Your draft will be removed and another player can take your instrument."}
              </p>
              <button
                className="gold"
                disabled={loading}
                onClick={() =>
                  confirm === "discard" ? exit() : control(confirm)
                }
              >
                {confirm === "discard"
                  ? "Discard unsaved edits"
                  : confirm === "submit"
                    ? "Submit and lock"
                    : "Leave band"}
              </button>
            </>
          )}
        </div>
      </div>
    ) : null;
  const overlay = login ? (
    <Login
      member={member}
      signup={login === 2}
      close={() => setLogin(0)}
      complete={() =>
        location.assign(
          invite ? "/?band=" + encodeURIComponent(invite) : "/?bands=1",
        )
      }
    />
  ) : lesson ? (
    <Tutorial
      close={() => teach(false)}
      finish={() => {
        teach(false);
        void lobby();
      }}
    />
  ) : flag && band ? (
    <Report
      close={() => flagging(false)}
      items={band.parts
        .filter((p) => p.done && p.seat !== band.mine)
        .map((p) => p.seat)}
      send={async (seat, reason) => {
        await call("report", { room: band.room, seat, reason });
      }}
    />
  ) : (
    modal
  );
  const toast = alert ? (
    <button
      className="toast"
      onClick={() => {
        flash("");
        if (!band) void lobby();
      }}
    >
      {alert}
    </button>
  ) : null;
  const welcome = home ? (
    <>
      <Welcome
        join={lobby}
        practice={() => {
          halt();
          setHome(false);
        }}
        tour={() => teach(true)}
        account={() => setLogin(1)}
        member={member}
        inbox={unread.length}
      />
      {overlay}
      {toast}
    </>
  ) : null;
  return { active, band, panel, modal: overlay, loading, welcome, toast };
}
function AudioMark() {
  return <Lock />;
}
