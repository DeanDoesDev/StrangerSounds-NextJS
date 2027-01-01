"use client";
import Reveal from "../shared/Reveal";
import { messages } from "../../lib/community.mjs";
import { useState, useEffect } from "react";
import { Link2, ArrowLeft, Check, Radio, X, Shuffle } from "lucide-react";
import { TurnNotice, clock } from "./TurnNotice";
import GenreGuide from "./GenreGuide";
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
    submitted,
    showSubmitted,
    expired,
    seconds,
    extend,
    renewing,
    checking,
    hasUnsynced,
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
  const [artist, setArtist] = useState(""),
    [credit, linkCredit] = useState(false);
  useEffect(() => {
    if (!member) return;
    const refresh = () => {
      void fetch("/api/artist")
        .then((r) => r.json())
        .then((d) => setArtist(d.artist?.handle || ""))
        .catch(() => {});
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [member]);
  const [hint, setHint] = useState(0);
  const [alias, setAlias] = useState(""),
    [title, setTitle] = useState("");
  const [link, setLink] = useState("");
  const hasNotes = useStudio(
    (state) => !!band && !!state.song.tracks[band.mine]?.notes.length,
  );
  const panel = (pause: () => void) =>
    band ? (
      <div className="bandbar">
        <button
          disabled={loading}
          onClick={() => (error ? ask("discard") : control("exit"))}
        >
          <ArrowLeft />
          Return home
        </button>
        <strong>
          <Radio />
          {band.finished === 4
            ? band.title || "Song complete"
            : band.locked
              ? "Song in progress"
              : "Turn " + (band.finished + 1) + " of 4"}{" "}
          · {band.room.slice(0, 6)}
        </strong>
        {band.title && band.day && (
          <a
            style={{ color: "var(--gold)" }}
            href={"/discover?day=" + band.day + "#" + band.room}
          >
            Discover ↗
          </a>
        )}
        {!!band.hint && !band.locked && (
          <span style={{ color: "var(--gold)" }}>
            Previous player · {messages[band.hint]}
          </span>
        )}
        {band.locked && band.finished < 4 && (
          <span>Your part is locked. Check My bands for the reveal.</span>
        )}
        <GenreGuide band={band} selected={idx} pause={pause} />
        {seconds !== null && seconds > 120 && !band.locked && (
          <button
            className="turnWarning"
            title="Extend your turn by 15 minutes"
            disabled={loading || renewing}
            onClick={extend}
          >
            {renewing
              ? "Checking…"
              : "Spot expires in " + clock(seconds) + " · Stay"}
          </button>
        )}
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
                {band.credits?.find((c) => c.seat === i)?.alias &&
                  " · " + band.credits.find((c) => c.seat === i)?.alias}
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
        {band.invite && band.finished < 4 && (
          <button
            onClick={async () => {
              const url = location.origin + "/invite?key=" + band.invite;
              try {
                await navigator.clipboard.writeText(url);
                notify(true);
                setTimeout(() => notify(false), 2500);
              } catch {
                setLink(url);
              }
            }}
          >
            <Link2 />
            {copied ? "Copied" : "Invite friends"}
          </button>
        )}
        {band.day && (
          <a style={{ color: "var(--gold)" }} href={"/listen?id=" + band.room}>
            Watch & export video ↗
          </a>
        )}
        {band.finished === 4 && band.pool && (
          <button
            title="Copy finished song link"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(
                  band.day
                    ? location.origin + "/listen?id=" + band.room
                    : location.href,
                );
                notify(true);
                setTimeout(() => notify(false), 2000);
              } catch {
                setLink(
                  band.day
                    ? location.origin + "/listen?id=" + band.room
                    : location.href,
                );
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
              onClick={() => {
                setTitle("");
                setAlias("");
                ask("submit");
              }}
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
              ? (band?.competition || band?.invite) && band.finished === 3
                ? "Name your song"
                : "Lock your track?"
              : "Release your seat?"}
        </h2>
        <p>
          {confirm === "discard"
            ? "Any unsaved edits will be lost. Close this dialog to keep retrying."
            : confirm === "submit"
              ? band?.finished === 3
                ? "This locks your part and completes the song."
                : "Your part will be locked. You can keep listening after you submit."
              : "Your draft will be removed and another player can take your instrument."}
        </p>
        {confirm === "submit" && band && (band.competition || band.invite) && (
          <div className="publicCredit">
            {band.invite ? (
              <p>Only this band’s members can see your private credit.</p>
            ) : (
              <p>
                The finished song and credits will be public on Discover. Voting
                opens the next day at midnight in Vancouver.
              </p>
            )}
            {band.finished < 3 && (
              <label>
                Message for the next player
                <select
                  value={hint}
                  onChange={(e) => setHint(+e.target.value)}
                  style={{
                    display: "block",
                    width: "100%",
                    background: "#17181c",
                    padding: 10,
                  }}
                >
                  {messages.map((m, i) => (
                    <option value={i} key={i}>
                      {m || "No message"}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {band.finished === 3 && (
              <label>
                Song title
                <input
                  autoFocus
                  required
                  placeholder="Name your song"
                  maxLength={64}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
            )}
            {band.competition &&
              (artist ? (
                <label>
                  <input
                    style={{ display: "inline", width: "auto", marginRight: 8 }}
                    type="checkbox"
                    checked={credit}
                    onChange={(e) => linkCredit(e.target.checked)}
                  />
                  Credit @{artist} and list on my profile
                </label>
              ) : (
                <a target="_blank" rel="noopener" href="/artist">
                  Set up an artist profile ↗
                </a>
              ))}
            {(!band.competition || !credit) && (
              <label>
                {band.invite ? "Band nickname" : "Public artist name"}{" "}
                (optional)
                <input
                  placeholder="Anonymous"
                  maxLength={28}
                  value={alias}
                  onChange={(e) => setAlias(e.target.value)}
                />
              </label>
            )}
          </div>
        )}
        <button
          className="gold"
          disabled={
            loading ||
            (confirm === "submit" &&
              !!(band?.competition || band?.invite) &&
              band.finished === 3 &&
              !title.trim())
          }
          onClick={() =>
            confirm === "discard"
              ? exit()
              : control(
                  confirm,
                  confirm === "submit"
                    ? {
                        alias: alias.trim(),
                        hint,
                        credit: !!band?.competition && credit,
                        title: band?.finished === 3 ? title.trim() : undefined,
                      }
                    : undefined,
                )
          }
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
            error ? (
              <button className="gold" disabled={loading} onClick={match}>
                Find or resume a song
              </button>
            ) : (
              <p role="status">Loading the song…</p>
            )
          ) : (
            <>
              <p>
                Write four bars on a random instrument. They repeat for eight
                bars unless you customize the second half. If you already have a
                turn, you’ll pick up where you left off.
              </p>
              <button className="gold" disabled={loading} onClick={match}>
                <Shuffle />
                {loading ? "Connecting…" : "Find or resume a song"}
              </button>
            </>
          )}
          <button disabled={loading} onClick={() => location.assign("/bands")}>
            My bands
          </button>
          <button disabled={loading} onClick={() => location.assign("/")}>
            Home
          </button>
        </div>
      </div>
    );
  const notice =
    !band.locked && (expired || (seconds !== null && seconds <= 120)) ? (
      <TurnNotice
        hasUnsynced={hasUnsynced}
        leave={() => control("leave")}
        band={band}
        seconds={seconds ?? 0}
        expired={expired}
        checking={checking}
        loading={loading}
        renewing={renewing}
        extend={extend}
        match={match}
        error={error}
        exit={exit}
      />
    ) : null;
  if (expired) return notice;
  return (
    <Editor
      key={band.room + String(band.locked)}
      idx={idx}
      select={select}
      band={band}
      loading={loading}
      panel={panel}
      modal={
        notice ??
        (submitted === band.room && band.finished < 4 ? (
          <Reveal
            title=""
            credits={band.credits}
            finished={band.finished}
            close={() => showSubmitted("")}
          />
        ) : (
          overlay
        ))
      }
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
