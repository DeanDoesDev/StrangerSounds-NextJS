"use client";
import { useState, useRef, useEffect } from "react";
import {
  ArrowLeft,
  AudioWaveform,
  Copy,
  Disc3,
  Download,
  FolderOpen,
  Music2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { initial, colors } from "../store";
import { Login } from "../shared/Login";
import {
  songs,
  studioURL,
  message,
  SongError,
  type Entry,
  type Project,
} from "../shared/songs";
import "../dashboard/library.css";

type Task = {
  action: "create" | "rename" | "duplicate" | "delete";
  entry?: Entry;
};
const labels = {
  create: "Create song",
  rename: "Rename",
  duplicate: "Duplicate",
  delete: "Delete song",
};

export default function MySongs() {
  const [items, list] = useState<Entry[]>([]),
    [loading, setLoading] = useState(true),
    [login, ask] = useState(false);
  const [query, search] = useState(""),
    [sort, order] = useState<"updated" | "created">("updated");
  const [error, report] = useState(""),
    [busy, working] = useState(""),
    [task, setTask] = useState<Task>(),
    [title, name] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef(0);
  function handle(e: unknown) {
    if (e instanceof SongError && e.status === 401) {
      list([]);
      ask(true);
    } else report(message(e));
  }
  async function refresh() {
    const n = ++request.current;
    try {
      const rows = await songs<Entry[]>("list");
      if (n === request.current) list(rows);
    } catch (e) {
      if (n === request.current) handle(e);
    } finally {
      if (n === request.current) setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
    const focus = () => void refresh();
    window.addEventListener("pageshow", focus);
    window.addEventListener("focus", focus);
    return () => {
      request.current++;
      window.removeEventListener("pageshow", focus);
      window.removeEventListener("focus", focus);
    };
  }, []);
  function prepare(action: Task["action"], entry?: Entry) {
    report("");
    name(
      entry
        ? (action === "duplicate"
            ? "Copy of " + entry.title
            : entry.title
          ).slice(0, 80)
        : "Untitled song",
    );
    setTask({ action, entry });
    dialog.current?.showModal();
  }
  async function commit() {
    if (!task || busy) return;
    const { action, entry } = task;
    working("Applying changes…");
    report("");
    try {
      const song =
        action === "create"
          ? {
              ...initial,
              tracks: initial.tracks.map((t) => ({ ...t, notes: [] })),
            }
          : undefined;
      const result = await songs(action, {
        id: entry?.id,
        rev: entry?.rev,
        title: title.trim(),
        song,
      });
      dialog.current?.close();
      if (action === "create") {
        location.assign(studioURL(result.id));
        return;
      }
      search("");
      await refresh();
    } catch (e) {
      dialog.current?.close();
      handle(e);
      await refresh();
    } finally {
      working("");
    }
  }
  async function download(entry: Entry) {
    working("Rendering " + entry.title + "…");
    report("");
    try {
      const [{ song }, { renderWav }] = await Promise.all([
        songs<Project>("read", { id: entry.id }),
        import("../audio"),
      ]);
      const blob = await renderWav(song);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = entry.title.replace(/[\\/:*?"<>|]/g, "-") + ".wav";
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch (e) {
      handle(e);
    } finally {
      working("");
    }
  }
  const visible = items
    .filter((i) => i.title.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => b[sort] - a[sort]);
  if (login)
    return (
      <Login
        signup={false}
        destination="/songs"
        close={() => location.assign("/")}
      />
    );
  return (
    <main className="collection soloShelf">
      <nav>
        <a className="brand" href="/">
          <span>
            <AudioWaveform />
          </span>
          StrangerSounds
        </a>
        <a href="/dashboard">
          <Disc3 size={17} /> My bands
        </a>
        <a href="/">
          <ArrowLeft size={16} />
          Home
        </a>
      </nav>
      <div className="collectionHeading">
        <div>
          <h1>My songs</h1>
          <p>Private solo projects · {items.length} saved</p>
        </div>
        <button
          className="sun"
          disabled={!!busy || loading}
          onClick={() => prepare("create")}
        >
          <Plus />
          New song
        </button>
      </div>
      <div className="filterBar">
        <label>
          <Search size={16} />
          <input
            type="search"
            aria-label="Search songs"
            placeholder="Search songs"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div>
          <button
            aria-pressed={sort === "updated"}
            onClick={() => order("updated")}
          >
            Last edited
          </button>
          <button
            aria-pressed={sort === "created"}
            onClick={() => order("created")}
          >
            Newest first
          </button>
        </div>
        <a href="/solo">
          <FolderOpen size={16} />
          Local draft
        </a>
      </div>
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            onClick={() => {
              report("");
              void refresh();
            }}
          >
            Refresh
          </button>
        </p>
      )}
      {(loading || busy) && <p role="status">{busy || "Loading songs…"}</p>}
      {!loading && !error && !visible.length && (
        <div className="emptyBands">
          <Music2 size={38} />
          <h2>
            {items.length ? "No matching songs" : "Start your first song"}
          </h2>
          <p>
            {items.length
              ? "Try a different title."
              : "Create a blank song or open your browser draft and choose Save to My songs."}
          </p>
        </div>
      )}
      {visible.map((entry) => (
        <div className="songCard" key={entry.id}>
          <a href={studioURL(entry.id)} className="songName">
            <span
              className="disc"
              style={{ color: colors[entry.id.charCodeAt(0) % 4] }}
            >
              <Disc3 size={30} />
            </span>
            <div>
              <strong>{entry.title}</strong>
              <small>
                {entry.bars} bars · {entry.bpm} BPM ·{" "}
                {sort === "updated" ? "Edited" : "Created"}{" "}
                {new Date(entry[sort]).toLocaleString(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </small>
            </div>
          </a>
          <div className="songTools">
            <a href={studioURL(entry.id)}>Edit</a>
            <button disabled={!!busy} onClick={() => download(entry)}>
              <Download /> WAV
            </button>
            <button
              aria-label={"Rename " + entry.title}
              title="Rename"
              disabled={!!busy}
              onClick={() => prepare("rename", entry)}
            >
              <Pencil />
            </button>
            <button
              aria-label={"Duplicate " + entry.title}
              title="Duplicate"
              disabled={!!busy}
              onClick={() => prepare("duplicate", entry)}
            >
              <Copy />
            </button>
            <button
              className="remove"
              aria-label={"Delete " + entry.title}
              title="Delete"
              disabled={!!busy}
              onClick={() => prepare("delete", entry)}
            >
              <Trash2 />
            </button>
          </div>
        </div>
      ))}
      <dialog ref={dialog} onClose={() => setTask(undefined)}>
        {task && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void commit();
            }}
          >
            <h2>{labels[task.action]}</h2>
            {task.action === "delete" ? (
              <p>
                Delete “{task.entry?.title}” permanently? You can’t undo this.
              </p>
            ) : (
              <input
                aria-label="Song title"
                required
                maxLength={80}
                value={title}
                onFocus={(e) => e.target.select()}
                onChange={(e) => name(e.target.value)}
              />
            )}
            <div className="songTools">
              <button
                type="button"
                disabled={!!busy}
                onClick={() => dialog.current?.close()}
              >
                Cancel
              </button>
              <button
                disabled={!!busy || (!title.trim() && task.action !== "delete")}
                className={task.action === "delete" ? "remove" : "sun"}
              >
                {labels[task.action]}
              </button>
            </div>
          </form>
        )}
      </dialog>
      <style jsx>{`
        .soloShelf nav {
          flex-wrap: wrap;
        }
        .soloShelf .brand {
          margin-right: auto;
        }
        .songCard,
        .songTools {
          display: flex;
          align-items: center;
          gap: 9px;
          flex-wrap: wrap;
        }
        .songCard {
          background: #1b1c21;
          border: 1px solid #31333a;
          border-radius: 16px;
          padding: 20px;
          margin: 12px 0;
        }
        .songName {
          flex: 1;
          min-width: 180px;
          overflow-wrap: anywhere;
        }
        .songName strong {
          font-size: 18px;
        }
        .songName small {
          color: #b4b6c1;
          margin-top: 6px;
          font-size: 12px;
        }
        .disc {
          background: #101114;
          border-radius: 12px;
          padding: 11px;
          display: grid;
          place-items: center;
        }
        .songTools button,
        .songTools a,
        .soloShelf p button {
          background: #30313b;
          padding: 10px 12px;
          font-size: 13px;
          border-radius: 8px;
          font-weight: 600;
        }
        .songTools a,
        .songTools button.sun {
          background: var(--gold);
          color: #15161a;
        }
        .songTools .remove {
          color: #ff929b;
        }
        .songTools button:hover,
        .songTools a:hover {
          filter: brightness(1.3);
        }
        dialog {
          margin: auto;
          background: #1c1d23;
          color: white;
          border: 1px solid #43454d;
          border-radius: 17px;
          width: min(420px, 90vw);
          padding: 25px;
          overflow-wrap: anywhere;
        }
        dialog::backdrop {
          background: #08090ccc;
        }
        dialog h2 {
          font-size: 24px;
          font-weight: bold;
        }
        dialog input {
          width: 100%;
          margin: 20px 0;
          background: #101114;
          padding: 13px;
          border-radius: 8px;
        }
        dialog .songTools {
          justify-content: flex-end;
        }
        @media (max-width: 740px) {
          .songName {
            flex-basis: 100%;
          }
          .songCard {
            padding: 14px;
          }
          .songTools {
            gap: 6px;
          }
          .songTools button,
          .songTools a {
            padding: 10px;
          }
          .soloShelf .brand {
            width: 100%;
          }
        }
      `}</style>
    </main>
  );
}
