"use client";
import { useEffect, useRef, useState } from "react";
import Editor from "../../shared/Editor";
import { presets, names, colors, useStudio, current } from "../../store";
import { guideSong, type Guide } from "../../multiplayer/guideSong";
import "./genres.css";

type Row = {
  pools: number[][];
  name: string;
  bpms: number[];
  rev: number;
  guide: Guide | null;
};
async function request(body: object) {
  const r = await fetch("/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Unable to load the catalog.");
  return data;
}

export default function Genres() {
  const [pools, setPools] = useState<number[][]>([]);
  const [rows, list] = useState<Row[]>([]),
    [active, select] = useState<Row | null>(null);
  const [name, title] = useState(""),
    [tempos, tempo] = useState(""),
    [tips, write] = useState<string[]>([]);
  const [idx, track] = useState(0),
    [session, start] = useState(0);
  const [busy, saving] = useState(false),
    [message, report] = useState(""),
    [dirty, mark] = useState(false);
  const modified = useRef(false);
  function change() {
    modified.current = true;
    mark(true);
    report("");
  }
  function clean() {
    modified.current = false;
    mark(false);
  }
  function open(row: Row | null, copy = false) {
    if (modified.current && !window.confirm("Discard unpublished edits?"))
      return;
    const base = guideSong(row?.name ?? "Freestyle", row?.guide);
    const bpm = row?.bpms[0] ?? 120;
    const tracks = structuredClone(base.tracks);
    if (!row) for (const t of tracks) t.notes = [];
    useStudio.setState({
      song: { bars: 4, bpm, tracks },
      back: [],
      forward: [],
    });
    select(copy ? null : row);
    setPools(row?.pools ?? presets.map((options) => options.map((_, i) => i)));
    title(copy ? "" : (row?.name ?? ""));
    tempo(row?.bpms.join(", ") ?? "120");
    write(row ? [...base.tips] : ["", "", "", ""]);
    track(0);
    report("");
    clean();
    start((v) => v + 1);
  }
  useEffect(() => {
    let live = true;
    request({ action: "genres" })
      .then((data: Row[]) => {
        if (!live) return;
        list(data);
        open(data[0] ?? null);
      })
      .catch((e) => {
        if (live) report(e.message);
      });
    const unsub = useStudio.subscribe(({ song }, prev) => {
      const musical = (s: typeof song) =>
        s.tracks.map(({ notes, preset, volume }) => ({
          notes,
          preset,
          volume,
        }));
      if (JSON.stringify(musical(song)) !== JSON.stringify(musical(prev.song)))
        change();
    });
    function protect(e: BeforeUnloadEvent) {
      if (modified.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", protect);
    return () => {
      live = false;
      unsub();
      window.removeEventListener("beforeunload", protect);
    };
  }, []);
  async function publish() {
    if (busy) return;
    if (pools.some((p) => !p.length))
      return report("Choose at least one sound in every role.");
    const bpms = [
      ...new Set(
        tempos
          .trim()
          .split(/[,\s]+/)
          .map(Number),
      ),
    ];
    if (
      !name.trim() ||
      !bpms.length ||
      bpms.some((v) => !Number.isInteger(v) || v < 50 || v > 220)
    ) {
      report("Enter a name and whole BPMs between 50 and 220.");
      return;
    }
    const snapshot = current();
    const missing = snapshot.tracks.findIndex(
      (t, i) => !t.notes.length || !tips[i]?.trim() || !t.volume,
    );
    if (missing >= 0) {
      track(missing);
      report(
        "Add notes, a playing tip and audible volume for " +
          names[missing] +
          ".",
      );
      return;
    }
    const guide = {
      tips: tips.map((t) => t.trim()),
      tracks: snapshot.tracks.map((t) => ({ ...t, mute: false, solo: false })),
    };
    saving(true);
    report("");
    try {
      const result = await request({
        action: "saveGenre",
        name: name.trim(),
        bpms,
        pools,
        rev: active?.rev ?? 0,
        create: !active,
        ...guide,
      });
      const row = { name: name.trim(), bpms, pools, rev: result.rev, guide };
      list((old) =>
        [...old.filter((g) => g.name !== row.name), row].sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      );
      select(row);
      title(row.name);
      if (
        JSON.stringify(current().tracks) === JSON.stringify(snapshot.tracks)
      ) {
        clean();
        report("Published. Reopen the genre badge to hear the update.");
      } else report("Published. You have newer unsaved edits.");
    } catch (e) {
      report((e as Error).message);
    } finally {
      saving(false);
    }
  }
  if (!session)
    return (
      <div style={{ padding: 32 }}>
        <a href="/admin">← Studio admin</a>
        <p role="status">{message || "Opening genre studio…"}</p>
      </div>
    );
  return (
    <Editor
      key={session}
      idx={idx}
      select={track}
      fixedBars
      panel={
        <div className="genreAdmin">
          <div className="gaRow">
            <a href="/admin">← Admin</a>
            <strong>Genre studio</strong>
            <select
              aria-label="Edit genre"
              disabled={busy}
              value={active?.name ?? ""}
              onChange={(e) =>
                open(rows.find((r) => r.name === e.target.value) ?? null)
              }
            >
              {!active && <option value="">New genre</option>}
              {rows.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name}
                  {r.guide ? " · custom" : ""}
                </option>
              ))}
            </select>
            <button disabled={busy} onClick={() => open(null)}>
              + New genre
            </button>
            {active && (
              <button disabled={busy} onClick={() => open(active, true)}>
                Use as template
              </button>
            )}
            <button className="publishGuide" disabled={busy} onClick={publish}>
              {busy ? "Publishing…" : "Publish genre"}
            </button>
          </div>
          <details
            className="metadata25"
            key={active?.name || "new"}
            open={!active}
          >
            <summary>Tempo & playing tips</summary>
            <div className="gaFields">
              {!active && (
                <label>
                  Genre name
                  <input
                    placeholder="Genre name"
                    maxLength={40}
                    disabled={busy}
                    value={name}
                    onChange={(e) => {
                      change();
                      title(e.target.value);
                    }}
                  />
                </label>
              )}
              <label>
                Allowed BPMs
                <input
                  disabled={busy}
                  placeholder="96, 100, 104"
                  value={tempos}
                  onChange={(e) => {
                    change();
                    tempo(e.target.value);
                  }}
                />
              </label>
              <label style={{ color: colors[idx] }}>
                {names[idx]} playing tip
                <textarea
                  rows={2}
                  maxLength={300}
                  value={tips[idx]}
                  disabled={busy}
                  onChange={(e) => {
                    change();
                    write(tips.map((v, i) => (i === idx ? e.target.value : v)));
                  }}
                />
              </label>
            </div>
          </details>
          <details className="soundRules">
            <summary>
              Band sounds ·{" "}
              {pools.map((pool, i) => names[i] + " " + pool.length).join(" / ")}
            </summary>
            <p>
              New bands draw one sound per role. Choose at least one per column.
              Solo projects and the example editor keep all sounds.
            </p>
            <div>
              {presets.map((choices, role) => (
                <fieldset key={role} disabled={busy}>
                  <legend style={{ color: colors[role] }}>{names[role]}</legend>
                  {choices.map((sound, id) => (
                    <label key={id}>
                      <input
                        type="checkbox"
                        checked={pools[role]?.includes(id) ?? false}
                        onChange={(e) => {
                          const add = e.currentTarget.checked;
                          change();
                          setPools((prev) =>
                            prev.map((pool, i) =>
                              i !== role
                                ? pool
                                : add
                                  ? [...pool, id]
                                  : pool.filter((v) => v !== id),
                            ),
                          );
                        }}
                      />
                      {sound}
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
          </details>
          <div role="status">
            {message ||
              (dirty ? "Unpublished edits · " : "") +
                "Choose a mixer track to edit its four bars and tip. Preview tempo, mute and solo are local. Publishing makes all four parts available."}
          </div>
        </div>
      }
    />
  );
}
