"use client";
import { More, BandArt } from "../shared/Pocket";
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
  const [hint, setHint] = useState("");
  const [alias, setAlias] = useState(""),
    [title, setTitle] = useState("");
  const [link, setLink] = useState("");
  const hasNotes = useStudio(
    (state) => !!band && !!state.song.tracks[band.mine]?.notes.length,
  );
  function home() {
    if (loading) return;
    if (error) ask("discard");
    else void control("exit");
  }
  const panel = (pause: () => void) =>
    band ? (
      <div className="bandbar group25">
        <button
          disabled={loading}
          aria-label="Return home"
          title="Return home"
          onClick={home}
        >
          <ArrowLeft />
          <span className="return25">Return home</span>
        </button>
        <strong>
          <Radio />
          {band.finished === 4
            ? band.title || "Song complete"
            : band.locked
              ? "Song in progress"
              : "Turn " + (band.finished + 1) + " of 4"}{" "}
        </strong>
        {!!band.hint && !band.locked && (
          <span
            style={{
              color: "var(--gold)",
              overflowWrap: "anywhere",
              whiteSpace: "normal",
              maxWidth: "100%",
              minWidth: 0,
            }}
          >
            Previous player ·{" "}
            <bdi>
              {typeof band.hint === "string" ? band.hint : messages[band.hint]}
            </bdi>
          </span>
        )}
        {band.locked && band.finished < 4 && (
          <span>Your part is in. Watch My bands for a New song badge.</span>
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
        <More label="Band">
          <small>
            #{band.room.slice(0, 6)} · {band.finished}/4 locked ·{" "}
            {band.locked && band.finished < 4
              ? band.composing
                ? "Composing"
                : "Waiting for a player"
              : status}
          </small>
          {band.title && band.day && (
            <a
              style={{ color: "var(--gold)" }}
              href={"/discover?day=theme-" + band.day + "#" + band.room}
            >
              Discover
            </a>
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
          {!band.locked && (
            <button disabled={loading} onClick={() => ask("leave")}>
              Leave band
            </button>
          )}
        </More>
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
            Listen & share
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
            <button
              className="gold"
              disabled={loading || !hasNotes}
              onClick={() => {
                setHint("");
                setTitle("");
                setAlias("");
                ask("submit");
              }}
            >
              Submit<span className="role25">{names[band.mine]}</span>
            </button>
          </>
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
        if (confirm !== "submit" && e.target === e.currentTarget && !loading) {
          ask("");
        }
      }}
    >
      <div className="lobby" role="dialog" aria-label="Bands">
        <button
          className="close"
          aria-label="Close confirmation"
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
              : "Leave this band?"}
        </h2>
        <p>
          {confirm === "discard"
            ? "Any unsaved edits will be lost. Close this dialog to keep retrying."
            : confirm === "submit"
              ? band?.finished === 3
                ? "You’re the last player. Submit to lock your part and hear the complete song."
                : "You won’t be able to edit this part again. The next player will hear it and add theirs."
              : "Leaving deletes your draft. To finish later, cancel and choose Return home instead."}
        </p>
        {confirm === "submit" && band && (band.competition || band.invite) && (
          <div className="publicCredit">
            {band.invite ? (
              <p>Only this band’s members can see your private credit.</p>
            ) : (
              <p>
                The finished song and credits will be public on Discover.{" "}
                {band.cutoffPassed
                  ? "The album deadline has passed. You can still finish and share this song."
                  : "Finish within an hour of this band’s original theme ending to enter voting."}
              </p>
            )}
            {band.finished < 3 && (
              <label>
                Message for the next player (optional)
                <textarea
                  placeholder="Try a bass fill in bar 4…"
                  aria-label="Message for the next player"
                  rows={2}
                  maxLength={200}
                  disabled={loading}
                  value={hint}
                  onChange={(e) => setHint(e.target.value)}
                  style={{
                    display: "block",
                    width: "100%",
                    background: "#101a2d",
                    color: "inherit",
                    fontSize: 16,
                    border: "1px solid var(--line)",
                    borderRadius: 10,
                    padding: 10,
                    resize: "vertical",
                  }}
                />
                <small>{hint.length}/200</small>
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
                  Set up an artist profile
                </a>
              ))}
            <small
              style={{ display: "block", color: "#abd4ff", lineHeight: 1.4 }}
            >
              +5 XP for submitting an audible part.{" "}
              {band.competition &&
                !band.invite &&
                (credit && artist
                  ? "+20 XP when this public song is complete."
                  : "Link your artist profile for a +20 XP completion bonus.")}
            </small>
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
        {error && <p role="alert">{error}</p>}
        {confirm === "submit" && seconds !== null && seconds <= 120 && (
          <button
            type="button"
            disabled={loading || renewing || !seconds}
            onClick={extend}
          >
            {seconds
              ? "Stay · " + clock(seconds) + " left"
              : "Checking your turn…"}
          </button>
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
                        hint:
                          band?.finished === 3
                            ? undefined
                            : hint.trim() || undefined,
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
          <BandArt />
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
                You get one instrument. Add sounds by tapping squares, then
                submit your part. You don’t need to wait for anyone else.
              </p>
              <p>
                Taking a break? Use Return home, then My bands → Your turn to
                resume within 15 minutes.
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
    !band.locked &&
    (expired ||
      (confirm !== "submit" && seconds !== null && seconds <= 120)) ? (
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
      onHome={home}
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
            room={band.room}
            inviteOnly={!!band.invite}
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
