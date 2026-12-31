"use client";
import { useState } from "react";
import { Link2, ArrowLeft, Check, Radio, X, Shuffle } from "lucide-react";
import Editor from "../shared/Editor";
import { Login } from "../shared/Login";
import { useInbox } from "../shared/useInbox";
import { call, songURL } from "../shared/bandClient";
import { Report } from "./Report";
import { useStudio, names, colors } from "../store";
import "./multiplayer.css";
import { useBandSession } from "./useBandSession";
export default function Multiplayer() {
  const { member, isPending, alert, flash } = useInbox();
  const {
    band,
    room,
    idx,
    select,
    loading,
    error,
    status,
    confirm,
    ask,
    control,
    exit,
    match,
  } = useBandSession(member);
  const [flag, flagging] = useState(false),
    [copied, notify] = useState(false);
  const [link, setLink] = useState("");
  const hasNotes = useStudio(
    (state) => !!band && !!state.song.tracks[band.mine]?.notes.length,
  );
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
            disabled={loading || !hasNotes}
            onClick={() => ask("submit")}
          >
            Submit {names[band.mine]}
          </button>
        </>
      )}
      <button
        className={band.locked ? "gold" : ""}
        disabled={loading}
        onClick={() => control("bands")}
      >
        My bands
      </button>
      {band.parts.some((p) => p.done && p.seat !== band.mine) && (
        <button onClick={() => flagging(true)}>Report</button>
      )}
      {error && <p>{error}</p>}
      {link && (
        <input readOnly value={link} onFocus={(e) => e.target.select()} />
      )}
    </div>
  ) : null;
  const modal = confirm ? (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) {
          ask("");
        }
      }}
    >
      <div className="lobby" role="dialog" aria-label="Bands">
        <button
          className="close"
          disabled={loading}
          onClick={() => {
            ask("");
          }}
        >
          <X />
        </button>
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
          onClick={() => (confirm === "discard" ? exit() : control(confirm))}
        >
          {confirm === "discard"
            ? "Discard unsaved edits"
            : confirm === "submit"
              ? "Submit and lock"
              : "Leave band"}
        </button>
      </div>
    </div>
  ) : null;

  const overlay =
    flag && band ? (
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

  if (isPending || room === null)
    return (
      <div className="matchPage" role="status">
        Opening multiplayer…
      </div>
    );
  if (!member)
    return (
      <Login
        signup={!room}
        close={() => location.assign("/")}
        destination={room ? songURL(room) : "/multiplayer"}
      />
    );
  if (!band)
    return (
      <div className="matchPage">
        <div className="lobby">
          <h2>{room ? "Opening your band" : "Play with others"}</h2>
          {error && <p role="alert">{error}</p>}
          {room ? (
            !error && <p role="status">Loading the song…</p>
          ) : (
            <>
              <p>
                Get a random instrument and add four bars to a song. If you
                already have a turn, you’ll pick up where you left off.
              </p>
              <button className="gold" disabled={loading} onClick={match}>
                <Shuffle />
                {loading ? "Connecting…" : "Find or resume a song"}
              </button>
            </>
          )}
          <button
            disabled={loading}
            onClick={() => location.assign("/dashboard")}
          >
            My bands
          </button>
          <button disabled={loading} onClick={() => location.assign("/")}>
            Home
          </button>
        </div>
      </div>
    );
  return (
    <Editor
      key={band.room + String(band.locked)}
      idx={idx}
      select={select}
      band={band}
      loading={loading}
      panel={panel}
      modal={overlay}
      toast={
        alert && (
          <button
            className="toast"
            onClick={() => {
              flash("");
              void control("bands");
            }}
          >
            {alert}
          </button>
        )
      }
    />
  );
}
