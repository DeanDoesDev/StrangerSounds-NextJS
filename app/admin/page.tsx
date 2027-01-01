"use client";
import { useEffect, useState, useRef } from "react";
import {
  AudioWaveform,
  Users,
  Disc3,
  Flag,
  Activity,
  Database,
  LayoutDashboard,
  Timer,
  RefreshCw,
  ArrowLeft,
  Search,
  Download,
  X,
  ShieldCheck,
  Headphones,
} from "lucide-react";
import { names, colors, initial, Note } from "../store";
import "./admin.css";

type User = {
  id: string;
  name: string;
  email: string;
  joined: string | number;
  admin: number;
  banned: number;
  verified: number;
  submissions: number;
  latest: number;
};
type Track = {
  room: string;
  seat: number;
  uid: string;
  done: number;
  since: number;
  until: number;
  hidden: number;
};
type Report = {
  room: string;
  reporter: string;
  uid: string;
  reason: string;
  created: number;
  role: number;
  reviewed: number | null;
};
type Snapshot = {
  me: string;
  now: number;
  users: User[];
  tracks: Track[];
  reports: Report[];
  feedback: { id: number; created: number; kind: string; body: string }[];
  log: { actor: string; action: string; target: string; created: number }[];
};
type Part = {
  bars: number;
  bpm: number;
  seat: number;
  preset: number;
  roundRobin?: boolean;
  notes: Note[];
};
type Task = {
  action: string;
  id: string;
  label: string;
  description: string;
  confirm?: string;
  reporter?: string;
  uid?: string;
  until?: number;
};
const pages = [
  "Overview",
  "Users",
  "Songs",
  "Reports",
  "Matchmaking",
  "Analytics",
  "Database",
];
const icons = [LayoutDashboard, Users, Disc3, Flag, Timer, Activity, Database];
const stamp = (v: number | string) =>
  new Date(v).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
const day = (v: number | string) => new Date(v).toISOString().slice(0, 10);
async function api(body: object) {
  const res = await fetch("/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok)
    throw Error(
      (await res.json().catch(() => null))?.error ||
        "Could not complete request. Refresh and try again.",
    );
  return res;
}
function Listen({ room, solo }: { room: string; solo: number }) {
  const [src, set] = useState(""),
    [error, report] = useState(false);
  useEffect(() => {
    let cancelled = false,
      url = "";
    async function render() {
      const audio = await import("../audio");
      const parts: Part[] = await (
        await api({ action: "parts", id: room })
      ).json();
      const song = structuredClone(initial);
      song.bars = parts[0]?.bars ?? 4;
      song.bpm = parts[0]?.bpm ?? 120;
      for (const [i, t] of song.tracks.entries()) {
        const part = parts.find((p) => p.seat === i);
        t.notes = part && (solo < 0 || i === solo) ? part.notes : [];
        t.preset = part?.preset ?? 0;
        t.roundRobin = part?.roundRobin;
      }
      if (!song.tracks.some((t) => t.notes.length)) throw Error();
      const blob = await audio.renderWav(song);
      if (!cancelled) {
        url = URL.createObjectURL(blob);
        set(url);
      }
    }
    render().catch(() => {
      if (!cancelled) report(true);
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [room, solo]);
  return src ? (
    <audio controls src={src} />
  ) : (
    <p>{error ? "No playable audio available." : "Preparing audio…"}</p>
  );
}
export default function Admin() {
  const [data, set] = useState<Snapshot>(),
    [tab, select] = useState(0),
    [q, search] = useState(""),
    [filter, choose] = useState("All"),
    [limit, more] = useState(40);
  const [busy, wait] = useState(false),
    [error, report] = useState(""),
    [notice, say] = useState(""),
    [user, inspect] = useState(""),
    [room, view] = useState(""),
    [solo, focus] = useState(-1);
  const [task, ask] = useState<Task>(),
    [answer, type] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  async function refresh() {
    wait(true);
    report("");
    try {
      set(await (await api({ action: "overview" })).json());
    } catch (e) {
      ask(undefined);
      set(undefined);
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void refresh();
    const recheck = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", recheck);
    window.addEventListener("pageshow", recheck);
    return () => {
      document.removeEventListener("visibilitychange", recheck);
      window.removeEventListener("pageshow", recheck);
    };
  }, []);
  useEffect(() => {
    if (task) {
      type("");
      dialog.current?.showModal();
    } else dialog.current?.close();
  }, [task]);
  function go(i: number) {
    select(i);
    more(40);
    search("");
    choose("All");
    inspect("");
    view("");
    focus(-1);
    say("");
    window.scrollTo(0, 0);
  }
  function openSong(id: string, seat = -1) {
    go(2);
    view(id);
    focus(seat);
    search(id);
  }
  function openUser(id: string) {
    go(1);
    inspect(id);
    search(id);
  }
  async function commit() {
    if (!task || busy) return;
    wait(true);
    report("");
    say("");
    try {
      const res = await api({ ...task, confirm: answer, name: answer });
      if (task.action === "backup") {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(await res.blob());
        a.download = "studio-" + Date.now() + ".sqlite";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      }
      ask(undefined);
      if (task.action === "delete") {
        inspect("");
        search("");
      }
      say(
        task.action === "backup" ? "Backup download started." : "Change saved.",
      );
      await refresh();
    } catch (e) {
      report((e as Error).message);
      ask(undefined);
    } finally {
      wait(false);
    }
  }
  if (!data)
    return (
      <div className="ops gate">
        <ShieldCheck size={36} />
        <h1>Studio admin</h1>
        <p>{error || "Checking access…"}</p>
        <a href="/">Return to StrangerSounds</a>
        {error && <button onClick={refresh}>Retry</button>}
      </div>
    );
  const { users, tracks, reports, now } = data;
  const byId = new Map(users.map((u) => [u.id, u]));
  const who = (id: string) => byId.get(id)?.name || "Deleted player";
  const groups = new Map<string, Track[]>();
  for (const t of tracks) {
    if (!groups.has(t.room)) groups.set(t.room, []);
    groups.get(t.room)!.push(t);
  }
  const songs = Array.from(groups, ([id, parts]) => {
    const count = parts.filter((t) => t.done).length,
      active = parts.find((t) => !t.done && t.until > now);
    const status = parts[0].hidden
      ? "Hidden"
      : count === 4
        ? "Complete"
        : active
          ? "Composing"
          : count
            ? "Waiting"
            : "Expired";
    return { id, parts, count, status, active };
  });
  const open = reports.filter((r) => !r.reviewed);
  const visible = songs.filter(
    (s) => s.status !== "Hidden" && s.status !== "Expired",
  );
  const finished = visible.filter((s) => s.count === 4).length;
  const drafts = tracks.filter((t) => !t.done && t.until > now);
  const expired = tracks.filter((t) => !t.done && t.until <= now);
  const u = byId.get(user),
    s = songs.find((a) => a.id === room);
  const match = (...values: string[]) =>
    values
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase().replace(/^#/, ""));
  const userList = users.filter(
    (x) =>
      match(x.id, x.name, x.email) &&
      (filter === "All" || (filter === "Banned" ? x.banned : x.admin)),
  );
  const songList = songs.filter(
    (x) =>
      match(x.id, ...x.parts.flatMap((t) => [t.uid, who(t.uid)])) &&
      (filter === "All" || filter === x.status),
  );
  const reportList = reports.filter(
    (r) =>
      match(r.room, r.reason, who(r.uid), who(r.reporter)) &&
      (filter === "All" || (filter === "Open" ? !r.reviewed : r.reviewed)),
  );
  const metric = (
    title: string,
    value: number | string,
    i: number,
    color: string,
  ) => (
    <button style={{ borderTopColor: color }} onClick={() => go(i)}>
      <span>{title}</span>
      <b>{value}</b>
    </button>
  );
  const bar = (title: string, n: number, total: number, color: string) => (
    <div className="opsMeter" key={title}>
      <div>
        {title}
        <b>{n}</b>
      </div>
      <div>
        <i
          style={{
            background: color,
            width: (100 * n) / Math.max(total, 1) + "%",
          }}
        />
      </div>
    </div>
  );
  const filters = (items: string[], hint: string, n: number) => (
    <div className="opsrow filters">
      <label>
        <Search size={16} />
        <input
          type="search"
          value={q}
          placeholder={hint}
          onChange={(e) => {
            search(e.target.value);
            more(40);
            inspect("");
            view("");
          }}
        />
      </label>
      {["All", ...items].map((f) => (
        <button
          key={f}
          aria-pressed={filter === f}
          onClick={() => {
            choose(f);
            more(40);
            inspect("");
            view("");
          }}
        >
          {f}
        </button>
      ))}
      <small>{n} results</small>
    </div>
  );
  const next = (n: number) =>
    n > limit ? (
      <button onClick={() => more(limit + 40)}>Show more</button>
    ) : null;
  const ban = (x: User) =>
    !x.admin && (
      <button
        onClick={() =>
          ask({
            action: x.banned ? "unblock" : "block",
            id: x.id,
            label: x.banned ? "Unban player" : "Ban player",
            description:
              x.email +
              (x.banned
                ? " will regain access to bands."
                : " will lose access to bands and any unfinished draft. Their account and submitted music remain."),
          })
        }
      >
        {x.banned ? "Unban" : "Ban"}
      </button>
    );
  const hide = (id: string, hidden: boolean) => (
    <button
      onClick={() =>
        ask({
          action: hidden ? "restore" : "hide",
          id,
          label: hidden ? "Restore song" : "Hide song",
          description:
            "Band #" +
            id.slice(0, 8) +
            (hidden
              ? " will return to the studio. Lost drafts cannot be restored."
              : " will disappear from history, playback and matchmaking. Unfinished turns will be discarded."),
        })
      }
    >
      {hidden ? "Restore" : "Hide song"}
    </button>
  );
  const rows = (list: typeof songs) =>
    list.map((x) => (
      <div className="opsrow entry" key={x.id}>
        <button className="grow" onClick={() => openSong(x.id)}>
          <Disc3 />
          <span>
            Band #{x.id.slice(0, 8)}
            <small>{stamp(x.parts[0].since)}</small>
          </span>
        </button>
        <div className="indicators">
          {names.map((a, i) => (
            <i
              key={a}
              title={a}
              style={{
                background: x.parts.some((t) => t.seat === i && t.done)
                  ? colors[i]
                  : "#393a43",
              }}
            />
          ))}
        </div>
        <span>
          {x.count}/4 · {x.status}
        </span>
        <button onClick={() => openSong(x.id)}>Inspect</button>
      </div>
    ));
  const reviews = (list: Report[]) =>
    list.map((r) => (
      <div className="entry" key={r.room + r.reporter}>
        <div className="opsrow">
          <b className="grow">
            {r.reason} · {names[r.role]}
          </b>
          <small>
            {r.reviewed ? "Resolved" : "Open"} · {stamp(r.created)}
          </small>
        </div>
        <p>
          Band #{r.room.slice(0, 8)} · {who(r.uid)} · Reported by{" "}
          {who(r.reporter)}
        </p>
        <div className="opsrow">
          <button onClick={() => openSong(r.room, r.role)}>
            <Headphones />
            Listen
          </button>
          {byId.has(r.uid) && (
            <button onClick={() => openUser(r.uid)}>Player</button>
          )}
          {byId.has(r.uid) && ban(byId.get(r.uid)!)}
          {hide(r.room, !!groups.get(r.room)?.[0].hidden)}
          <button
            className="primary"
            onClick={() =>
              ask({
                action: r.reviewed ? "reopen" : "resolve",
                id: r.room,
                reporter: r.reporter,
                label: r.reviewed ? "Reopen report" : "Resolve report",
                description:
                  "Change this report’s status only. The song and player stay as they are.",
              })
            }
          >
            {r.reviewed ? "Reopen" : "Resolve"}
          </button>
        </div>
      </div>
    ));
  const days = Array.from({ length: 14 }, (_, i) =>
    day(now - (13 - i) * 86400000),
  );
  const joined = days.map(
    (d) => users.filter((x) => day(x.joined) === d).length,
  );
  const daysByUser = new Map<string, Set<string>>();
  for (const t of tracks)
    if (t.done) {
      if (!daysByUser.has(t.uid)) daysByUser.set(t.uid, new Set());
      daysByUser.get(t.uid)!.add(day(t.since));
    }
  const returning = users.filter(
    (x) => (daysByUser.get(x.id)?.size ?? 0) >= 2,
  ).length;
  const instruments = names.map(
    (_, i) => tracks.filter((t) => t.done && t.seat === i && !t.hidden).length,
  );
  return (
    <div className="ops">
      <div className="rail">
        <a href="/">
          <AudioWaveform size={26} />
          StrangerSounds
        </a>
        <small>ADMIN</small>
        <select
          className="adminSelect25"
          aria-label="Admin section"
          value={tab}
          onChange={(e) => {
            const v = e.target.value;
            if (v === "genres") location.assign("/admin/genres");
            else go(Number(v));
          }}
        >
          {pages.map((name, i) => (
            <option value={i} key={name}>
              {name}
              {i === 3 && open.length ? " (" + open.length + ")" : ""}
            </option>
          ))}
          <option value="genres">Genres &amp; examples</option>
        </select>
        <div>
          {pages.map((name, i) => {
            const Icon = icons[i];
            return (
              <button key={name} aria-pressed={tab === i} onClick={() => go(i)}>
                <Icon />
                {name}
                {i === 3 && open.length > 0 && <b>{open.length}</b>}
              </button>
            );
          })}
        </div>
        <a href="/admin/genres" style={{ gridColumn: "1 / -1", fontSize: 15 }}>
          <AudioWaveform size={18} /> Genres &amp; examples
        </a>
        <a href="/" className="back">
          <ArrowLeft />
          Back to studio
        </a>
      </div>
      <div className="opsWorkspace">
        <div className="opsrow">
          <div className="grow">
            <small>STUDIO ADMIN</small>
            <h1>{pages[tab]}</h1>
          </div>
          <button
            disabled={busy}
            onClick={() => {
              say("");
              void refresh();
            }}
          >
            <RefreshCw />
            {busy ? "Loading…" : "Refresh"}
          </button>
        </div>
        <p>
          {who(data.me)} · Updated {stamp(now)}
        </p>
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {(tab === 0 || tab === 5) && (
          <div className="metrics">
            {metric("Registered users", users.length, 1, colors[0])}
            {metric("Completed songs", finished, 2, colors[1])}
            {metric("Active drafts", drafts.length, 4, colors[2])}
            {metric("Open reports", open.length, 3, colors[3])}
          </div>
        )}
        {tab === 0 && (
          <>
            <div className="pair">
              <div className="panel">
                <h2>Band progress</h2>
                {["Composing", "Waiting", "Complete"].map((f, i) =>
                  bar(
                    f,
                    visible.filter((x) => x.status === f).length,
                    visible.length,
                    colors[[2, 0, 1][i]],
                  ),
                )}
                <button onClick={() => go(4)}>View matchmaking →</button>
              </div>
              <div className="panel">
                <h2>Review queue</h2>
                {open.length ? (
                  reviews(open.slice(0, 1))
                ) : (
                  <p>No reports need attention.</p>
                )}
                <button onClick={() => go(3)}>All reports →</button>
              </div>
            </div>
            <div className="panel">
              <h2>Recent bands</h2>
              {rows(songs.slice(0, 6))}
              {!songs.length && (
                <p>Bands appear after the first player joins.</p>
              )}
            </div>
          </>
        )}
        {tab === 1 && (
          <>
            {filters(
              ["Banned", "Admins"],
              "Name, email or ID",
              userList.length,
            )}
            {u && (
              <div className="panel detail">
                <button
                  className="close"
                  aria-label="Close"
                  onClick={() => {
                    inspect("");
                    search("");
                  }}
                >
                  <X />
                </button>
                <h2>{u.name}</h2>
                <p>
                  {u.email} · {u.verified ? "Verified" : "Unverified"} · Joined{" "}
                  {stamp(u.joined)}
                </p>
                <code>{u.id}</code>
                <p>
                  {u.submissions} submitted parts ·{" "}
                  {u.latest ? "Latest " + stamp(u.latest) : "No submissions"}
                </p>
                <div className="opsrow">
                  <button
                    onClick={() => {
                      go(2);
                      search(u.id);
                    }}
                  >
                    View bands
                  </button>
                  {u.admin ? (
                    <b>Protected admin</b>
                  ) : (
                    <>
                      <button
                        onClick={() =>
                          ask({
                            action: "rename",
                            id: u.id,
                            label: "Rename player",
                            description:
                              "Enter a new display name for " + u.email,
                          })
                        }
                      >
                        Rename
                      </button>
                      {ban(u)}
                      <button
                        className="danger"
                        onClick={() =>
                          ask({
                            action: "delete",
                            id: u.id,
                            label: "Delete account",
                            description:
                              "Permanently remove this login, sessions, reports they filed and any draft. Submitted music remains anonymous. Type " +
                              u.email +
                              " to confirm.",
                            confirm: u.email,
                          })
                        }
                      >
                        Delete account
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
            <div className="panel">
              {userList.slice(0, limit).map((x) => (
                <div className="opsrow entry" key={x.id}>
                  <button
                    className="grow"
                    onClick={() => {
                      inspect(x.id);
                      window.scrollTo(0, 0);
                    }}
                  >
                    <span>
                      {x.name}
                      <small>{x.email}</small>
                    </span>
                  </button>
                  <span>
                    {x.admin ? "Admin" : x.banned ? "Banned" : "Active"}
                  </span>
                  <button
                    onClick={() => {
                      inspect(x.id);
                      window.scrollTo(0, 0);
                    }}
                  >
                    Inspect
                  </button>
                </div>
              ))}
              {next(userList.length)}
            </div>
          </>
        )}
        {tab === 2 && (
          <>
            {filters(
              ["Complete", "Waiting", "Composing", "Hidden"],
              "Band ID or player",
              songList.length,
            )}
            {s && (
              <div className="panel detail">
                <button
                  className="close"
                  aria-label="Close"
                  onClick={() => {
                    view("");
                    search("");
                  }}
                >
                  <X />
                </button>
                <h2>
                  Band #{room.slice(0, 8)} · {s.status}
                </h2>
                <code>{room}</code>
                {s.count > 0 && (
                  <>
                    <div className="opsrow">
                      <button
                        aria-pressed={solo === -1}
                        onClick={() => focus(-1)}
                      >
                        Full mix
                      </button>
                      {hide(room, s.status === "Hidden")}
                    </div>
                    <Listen key={room + solo} room={room} solo={solo} />
                  </>
                )}
                {s.parts.map((t) => (
                  <div className="opsrow entry" key={t.seat}>
                    <b style={{ color: colors[t.seat] }}>{names[t.seat]}</b>
                    <button
                      className="grow"
                      disabled={!byId.has(t.uid)}
                      onClick={() => openUser(t.uid)}
                    >
                      {who(t.uid)}
                    </button>
                    {t.done ? (
                      <button
                        aria-pressed={solo === t.seat}
                        onClick={() => focus(t.seat)}
                      >
                        Solo {names[t.seat]}
                      </button>
                    ) : (
                      <small>{t.until > now ? "Draft" : "Expired"}</small>
                    )}
                  </div>
                ))}
                <p>Only submitted parts are audible.</p>
              </div>
            )}
            <div className="panel">
              {rows(songList.slice(0, limit))}
              {next(songList.length)}
            </div>
          </>
        )}
        {tab === 3 && (
          <>
            {filters(
              ["Open", "Resolved"],
              "Player, reason or band",
              reportList.length,
            )}
            <div className="panel">
              {reviews(reportList.slice(0, limit))}
              {!reportList.length && <p>No matching reports.</p>}
              {next(reportList.length)}
            </div>
          </>
        )}
        {tab === 4 && (
          <>
            <div className="panel">
              <h2>Current turns · {drafts.length}</h2>
              <p>
                Active reservations expire after 15 minutes of inactivity.
                Refresh to check remaining time.
              </p>
              {drafts.map((t) => (
                <div className="opsrow entry" key={t.room + t.uid}>
                  <button onClick={() => openUser(t.uid)}>{who(t.uid)}</button>
                  <span className="grow">
                    {names[t.seat]} · {Math.ceil((t.until - now) / 60000)} min
                    left
                  </span>
                  <button onClick={() => openSong(t.room)}>
                    Band #{t.room.slice(0, 8)}
                  </button>
                </div>
              ))}
            </div>
            <div className="panel">
              <h2>Expired drafts · {expired.length}</h2>
              <p>
                Matchmaking clears expired turns automatically on the next
                match.
              </p>
              {expired.map((t) => (
                <div className="opsrow entry" key={t.room + t.uid}>
                  <span className="grow">
                    {who(t.uid)} · {names[t.seat]} · {stamp(t.until)}
                  </span>
                  <button
                    onClick={() =>
                      ask({
                        action: "release",
                        id: t.room,
                        uid: t.uid,
                        until: t.until,
                        label: "Release turn",
                        description:
                          "Permanently discard this expired draft. Submitted parts stay intact.",
                      })
                    }
                  >
                    Release
                  </button>
                </div>
              ))}
            </div>
            <div className="panel">
              <h2>Waiting for another player</h2>
              {rows(visible.filter((x) => x.status === "Waiting"))}
            </div>
          </>
        )}
        {tab === 5 && (
          <>
            <div className="panel">
              <h2>Daily registrations</h2>
              <p>Last 14 days · UTC · Existing accounts</p>
              <div className="bars">
                {days.map((d, i) => (
                  <div key={d} title={d}>
                    <b>{joined[i]}</b>
                    <i
                      style={{
                        height: Math.max(
                          2,
                          (120 * joined[i]) / Math.max(1, ...joined),
                        ),
                      }}
                    />
                    <small>{d.slice(8)}</small>
                  </div>
                ))}
              </div>
              <p>
                {days[0]} — {days[13]}
              </p>
            </div>
            <div className="pair">
              <div className="panel">
                <h2>Participation</h2>
                <h1>
                  {visible.length
                    ? Math.round((100 * finished) / visible.length) + "%"
                    : "—"}
                </h1>
                <p>
                  {finished} of {visible.length} visible, unexpired bands
                  completed
                </p>
                <h1>{returning}</h1>
                <p>Players who submitted on at least two different UTC days</p>
              </div>
              <div className="panel">
                <h2>Submitted parts</h2>
                {names.map((name, i) =>
                  bar(
                    name,
                    instruments[i],
                    Math.max(...instruments),
                    colors[i],
                  ),
                )}
                <p>
                  Instruments are assigned randomly. Counts reflect submissions,
                  not player preferences.
                </p>
              </div>
            </div>
          </>
        )}
        {tab === 6 && (
          <>
            <div className="panel">
              <h2>SQLite backup</h2>
              <p>
                Download a consistent copy of the database, including player
                emails, login sessions and password hashes. Store it privately.
                Solo projects remain in the player’s browser.
              </p>
              <button
                className="primary"
                onClick={() =>
                  ask({
                    action: "backup",
                    id: "database",
                    label: "Download backup",
                    description:
                      "Anyone with this file may be able to access player accounts. Type BACKUP to download to this device.",
                    confirm: "BACKUP",
                  })
                }
              >
                <Download />
                Download backup
              </button>
            </div>
            <div className="panel">
              <h2>Recent admin activity</h2>
              <details>
                <summary>
                  Feedback and browser errors ({data.feedback.length})
                </summary>
                {data.feedback.map((n) => (
                  <p key={n.id} style={{ overflowWrap: "anywhere" }}>
                    {stamp(n.created)} · {n.kind} · {n.body}
                  </p>
                ))}
              </details>
              {data.log.map((l, i) => (
                <div key={i} className="opsrow entry">
                  <b>{l.action}</b>
                  <span className="grow">{l.target}</span>
                  <small>
                    {l.actor === "console" ? "Local console" : who(l.actor)} ·{" "}
                    {stamp(l.created)}
                  </small>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <dialog ref={dialog} onCancel={() => ask(undefined)}>
        {task && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void commit();
            }}
          >
            <h2>{task.label}</h2>
            <p>{task.description}</p>
            {(task.confirm || task.action === "rename") && (
              <input
                aria-label="Confirmation or name"
                autoComplete="off"
                required
                maxLength={task.action === "rename" ? 64 : 320}
                value={answer}
                onChange={(e) => type(e.target.value)}
              />
            )}
            <div className="opsrow">
              <button
                type="button"
                disabled={busy}
                onClick={() => ask(undefined)}
              >
                Cancel
              </button>
              <button
                className="primary"
                disabled={busy || (!!task.confirm && answer !== task.confirm)}
              >
                {task.label}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
