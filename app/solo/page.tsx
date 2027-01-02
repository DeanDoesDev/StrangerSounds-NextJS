"use client";
import { More } from "../shared/Pocket";
import { DailyTheme } from "../shared/DailyTheme";
import { useState, useRef, useEffect } from "react";
import { Headphones, Users, FolderOpen, Save } from "lucide-react";
import Editor from "../shared/Editor";
import { Login } from "../shared/Login";
import { useInbox } from "../shared/useInbox";
import { key, useStudio, initial, type Song } from "../store";
import {
  songs,
  studioURL,
  SongError,
  message,
  type Project,
} from "../shared/songs";

export default function Solo() {
  const [origin, setOrigin] = useState<Project["source"]>();
  const [idx, select] = useState(0),
    [ready, mount] = useState(false),
    [title, name] = useState("Local draft"),
    [id, identify] = useState("");
  const [status, show] = useState(""),
    [error, report] = useState(""),
    [login, ask] = useState(false),
    [busy, wait] = useState(false);
  const { member, isPending, alert } = useInbox();
  const [proposed, setProposed] = useState<string | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (member && !params.get("song") && params.has("save")) {
      window.history.replaceState(null, "", "/solo");
      setProposed("Untitled song");
    }
  }, [member]);
  const flush = useRef<() => Promise<boolean>>(async () => true);
  const dirty = useRef(false);
  useEffect(() => {
    let alive = true;
    const songId = new URLSearchParams(location.search).get("song") || "";
    identify(songId);
    let unsubscribe: (() => void) | undefined,
      timer: ReturnType<typeof setTimeout> | undefined;
    let rev = 0,
      pending: Promise<boolean> | null = null,
      version = 0;
    async function drain() {
      while (alive && dirty.current) {
        const v = version;
        show("Saving…");
        try {
          const result = await songs("save", {
            id: songId,
            rev,
            song: useStudio.getState().song,
          });
          rev = result.rev;
          if (v === version) dirty.current = false;
        } catch (e) {
          if (alive) {
            show("Unsaved");
            report(
              e instanceof SongError && e.status === 409
                ? "Another tab saved a newer version. Your edits here are unsaved. Reloading will discard them."
                : message(e),
            );
          }
          return false;
        }
      }
      if (alive) {
        show("Saved to My songs");
        report("");
      }
      return true;
    }
    function save() {
      clearTimeout(timer);
      if (!pending)
        pending = drain().finally(() => {
          pending = null;
        });
      return pending;
    }
    async function open() {
      let song = structuredClone(initial);
      if (songId) {
        try {
          const record = await songs<Project>("read", { id: songId });
          if (!alive) return;
          song = record.song;
          rev = record.rev;
          name(record.title);
          setOrigin(record.source);
          show("Saved to My songs");
        } catch (e) {
          if (!alive) return;
          if (e instanceof SongError && e.status === 401) ask(true);
          else report(message(e));
          return;
        }
      } else {
        try {
          const raw = localStorage.getItem(key);
          if (raw) {
            const draft = JSON.parse(raw);
            if (draft.bars > 4 && !localStorage.getItem(key + "-legacy"))
              localStorage.setItem(key + "-legacy", raw);
            draft.bars = Math.max(1, draft.bars);
            song = draft;
          }
          show("Saved locally");
        } catch {
          show("Session only");
        }
      }
      useStudio.setState({ song, back: [], forward: [] });
      if (songId) flush.current = save;
      unsubscribe = useStudio.subscribe(({ song }) => {
        if (!songId) {
          try {
            localStorage.setItem(key, JSON.stringify(song));
            show("Saved locally");
            dirty.current = false;
          } catch {
            show("Session only");
            dirty.current = true;
          }
          return;
        }
        dirty.current = true;
        version++;
        show("Unsaved edits");
        clearTimeout(timer);
        timer = setTimeout(save, 550);
      });
      mount(true);
    }
    const guard = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const onHide = () => {
      if (document.hidden && songId && dirty.current) void save();
    };
    void open();
    window.addEventListener("beforeunload", guard);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      alive = false;
      clearTimeout(timer);
      unsubscribe?.();
      window.removeEventListener("beforeunload", guard);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);
  async function go(path: string) {
    if (busy) return;
    wait(true);
    if (await flush.current()) location.assign(path);
    wait(false);
  }
  async function saveCurrent() {
    if (busy) return;
    if (!id) {
      if (member) setProposed("Untitled song");
      else ask(true);
      return;
    }
    wait(true);
    try {
      await flush.current();
    } finally {
      wait(false);
    }
  }
  async function saveDraft() {
    if (busy || id) return;
    if (!member) {
      ask(true);
      return;
    }
    const newTitle = proposed?.trim();
    if (!newTitle) return;
    const snapshot = useStudio.getState().song;
    wait(true);
    try {
      const created = await songs("create", {
        title: newTitle,
        song: snapshot,
      });
      if (snapshot !== useStudio.getState().song) {
        report(
          "Song saved. You made more edits while saving, so this project is still open.",
        );
        return;
      }
      dirty.current = false;
      location.assign(studioURL(created.id));
    } catch (e) {
      setProposed(null);
      report(message(e));
    } finally {
      wait(false);
    }
  }
  const modal = login ? (
    <Login
      signup={false}
      close={() => (id ? location.assign("/songs") : ask(false))}
      destination={id ? studioURL(id) : "/solo?save=1"}
    />
  ) : proposed !== null ? (
    <div className="veil">
      <div
        className="lobby"
        role="dialog"
        aria-modal="true"
        aria-label="Save song"
      >
        <h2>Save to My songs</h2>
        <p>
          This song will be private to your account. Your browser draft will
          stay on this device.
        </p>
        <form
          className="access"
          onSubmit={(e) => {
            e.preventDefault();
            void saveDraft();
          }}
        >
          <input
            autoFocus
            onFocus={(e) => e.target.select()}
            aria-label="Song name"
            value={proposed}
            required
            maxLength={80}
            onChange={(e) => setProposed(e.target.value)}
          />
          <button className="gold" disabled={busy || !proposed.trim()}>
            {busy ? "Saving…" : "Save song"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setProposed(null)}
          >
            Cancel
          </button>
        </form>
      </div>
    </div>
  ) : null;
  if (!ready)
    return (
      modal || (
        <div className="veil">
          <div className="lobby">
            <h2>{error || "Opening solo studio…"}</h2>
            {error && (
              <>
                <button onClick={() => location.reload()}>Retry</button>
                <button onClick={() => location.assign("/songs")}>
                  My songs
                </button>
              </>
            )}
          </div>
        </div>
      )
    );
  const panel = (
    <div className="bandbar solo25">
      <strong style={{ overflowWrap: "anywhere" }}>
        <Headphones /> {title}
      </strong>

      <button disabled={busy} onClick={() => go("/")}>
        Home
      </button>
      <More label="Project">
        {origin && (
          <div style={{ padding: 10, overflowWrap: "anywhere" }}>
            Private {origin.kind} ·{" "}
            {origin.room ? (
              <a href={"/listen?id=" + origin.room}>{origin.label}</a>
            ) : (
              origin.label
            )}
          </div>
        )}
        <DailyTheme compact />
        <button disabled={busy} onClick={() => go("/songs")}>
          <FolderOpen />
          My songs
        </button>
        <button
          disabled={busy}
          onClick={() =>
            id
              ? window.open("/tutorial", "_blank", "noopener")
              : go("/tutorial?from=solo")
          }
        >
          Tutorial
        </button>
        <button disabled={busy} onClick={() => go("/multiplayer")}>
          <Users />
          Play with others
        </button>
      </More>
      <button
        className="gold"
        disabled={busy || (!id && isPending)}
        onClick={() => void saveCurrent()}
      >
        <Save />
        {id ? (status === "Saving…" ? "Saving…" : "Save") : "Save to My songs"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
  return (
    <Editor
      onHome={() => void go("/")}
      soloTitle={title}
      sourceCredits={origin?.credits}
      idx={idx}
      select={select}
      panel={panel}
      saveStatus={status}
      modal={modal}
      toast={
        alert && (
          <button className="toast" onClick={() => go("/bands")}>
            {alert}
          </button>
        )
      }
    />
  );
}
