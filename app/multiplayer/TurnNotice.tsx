"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { Clock3, Shuffle, Save, ArrowLeft } from "lucide-react";
import { current, names } from "../store";
import { songs, studioURL, message } from "../shared/songs";
import type { Band } from "../shared/bandClient";
import "./turn.css";

export function clock(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

type Notice = {
  band: Band;
  seconds: number;
  expired: boolean;
  checking: boolean;
  loading: boolean;
  renewing: boolean;
  extend: () => Promise<void>;
  match: () => Promise<void>;
  hasUnsynced: () => boolean;
  leave: () => Promise<void>;
  error: string;
  exit: (path: string) => void;
};
export function TurnNotice({
  band,
  seconds,
  expired,
  checking,
  loading,
  renewing,
  extend,
  match,
  error,
  exit,
  leave,
  hasUnsynced,
}: Notice) {
  const box = useRef<HTMLDialogElement>(null);
  const [pending, save] = useState(false),
    [id, saved] = useState(""),
    [problem, report] = useState("");
  const waiting = pending || loading || renewing || checking;
  const hasNotes = !!current().tracks[band.mine]?.notes.length;
  useLayoutEffect(() => {
    const dialog = box.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  function canExit() {
    return (
      id ||
      !hasNotes ||
      !hasUnsynced() ||
      window.confirm(
        "Some edits are only in this tab. Leave without saving them?",
      )
    );
  }
  async function recover() {
    if (waiting || id) return;
    save(true);
    report("");
    const t = current().tracks[band.mine];
    try {
      // Include late local edits that may never have reached autosave.
      const copy = await songs("recover", {
        lease: band.lease,
        part: {
          volume: t.volume,
          swing: t.swing,
          reverb: t.reverb,
          delay: t.delay,
          preset: t.preset,
          roundRobin: t.roundRobin,
          notes: t.notes,
          linked: t.linked,
        },
      });
      saved(copy.id);
    } catch (e) {
      report(message(e));
    } finally {
      save(false);
    }
  }
  return (
    <dialog
      className="turnDialog"
      ref={box}
      aria-labelledby="turnTitle"
      onCancel={(e) => e.preventDefault()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="turnLabel">
        <Clock3 size={15} />
        {names[band.mine]} · {band.genre} · {band.bpm} BPM
      </div>
      {expired ? (
        <>
          <h2 id="turnTitle">Your turn expired</h2>
          <p>
            Your spot was released after 15 minutes of inactivity. You can still
            join another song.
          </p>
          {id ? (
            <p role="status">
              Saved privately. <a href={studioURL(id)}>Open in My songs</a>
            </p>
          ) : (
            hasNotes && (
              <>
                <p>
                  Keep just your {names[band.mine].toLowerCase()} part. Save now
                  to include any offline edits. My bands can recover synced
                  notes for up to seven days.
                </p>
                <button
                  className="turnSave"
                  disabled={waiting}
                  onClick={recover}
                >
                  <Save />
                  {pending ? "Saving…" : "Save my part to My songs"}
                </button>
              </>
            )
          )}
          <button
            className="turnPrimary"
            disabled={waiting}
            onClick={() => {
              if (canExit()) {
                report("");
                void match();
              }
            }}
          >
            <Shuffle />
            {loading ? "Finding a song…" : "Find a new song"}
          </button>
          <button
            disabled={waiting}
            onClick={() => {
              if (canExit()) exit("/bands");
            }}
          >
            <ArrowLeft />
            Return to My bands
          </button>
        </>
      ) : (
        <>
          <h2 id="turnTitle">
            {seconds ? "Still making music?" : "Checking your spot"}
          </h2>
          <div
            role="timer"
            className={"turnDigits" + (seconds <= 30 ? " turnUrgent" : "")}
          >
            {clock(seconds)}
          </div>
          <p>
            {seconds
              ? "Confirm you’re still here to keep your spot for another 15 minutes."
              : "Editing is paused until we can verify your turn. Keep this tab open while you reconnect."}
          </p>
          <button className="turnPrimary" disabled={waiting} onClick={extend}>
            {renewing || checking
              ? "Checking…"
              : seconds
                ? "I’m still here"
                : "Retry connection"}
          </button>
          {seconds > 0 ? (
            <button
              disabled={waiting}
              onClick={() => {
                if (window.confirm("Release your spot and discard this draft?"))
                  void leave();
              }}
            >
              Leave band
            </button>
          ) : (
            <button
              disabled={waiting}
              onClick={() => {
                if (canExit()) exit("/bands");
              }}
            >
              Return to My bands
            </button>
          )}
        </>
      )}
      {(problem || error) && <p role="alert">{problem || error}</p>}
    </dialog>
  );
}
