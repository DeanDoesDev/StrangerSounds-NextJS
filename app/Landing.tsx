"use client";
import { DailyTheme } from "./shared/DailyTheme";
import { useState, useEffect, useRef } from "react";
import { Login } from "./shared/Login";
import { useInbox } from "./shared/useInbox";
import { songURL } from "./shared/bandClient";
import {
  ArrowRight,
  AudioWaveform,
  Headphones,
  Play,
  ArrowUpRight,
  UserRound,
  Drum,
  Music2,
  Piano,
  Radio,
  Bell,
} from "lucide-react";
import { colors, names } from "./store";
import * as audio from "./audio";
const icons = [Drum, AudioWaveform, Piano, Music2];
export default function Landing() {
  const { member, isPending, alert, unread } = useInbox();
  const [login, setLogin] = useState(0);
  const account = () => setLogin(1);
  const join = () => (member ? location.assign("/bands") : setLogin(2));
  const practice = () => location.assign("/solo");
  const tour = () => location.assign("/tutorial");
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const band = p.get("band");
    if (band) {
      location.replace(songURL(band));
      return;
    }
    if (isPending) return;
    if (p.has("token")) setLogin(1);
    else if (member) location.replace(p.has("bands") ? "/bands" : "/dashboard");
    else if (p.has("bands")) setLogin(2);
  }, [isPending, member]);
  const [hit, setHit] = useState(-1);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      audio.stop(true);
    },
    [],
  );
  return (
    <div className="cover">
      {login !== 0 && (
        <Login
          member={member}
          signup={login === 2}
          close={() => {
            setLogin(0);
            window.history.replaceState(null, "", "/");
          }}
          destination="/dashboard"
        />
      )}
      {alert && (
        <button className="toast" onClick={join}>
          {alert}
        </button>
      )}
      <nav>
        <div className="brand">
          <span>
            <AudioWaveform />
          </span>
          StrangerSounds
        </div>
        <div
          className="links"
          style={{ flexWrap: "wrap", justifyContent: "flex-end" }}
        >
          <button onClick={()=>location.assign("/discover")}>Discover</button>
          <button onClick={tour}>How to play</button>
          <button onClick={() => location.assign("/songs")}>My songs</button>
          {member && (
            <button onClick={join}>
              <Bell />
              My bands {unread > 0 && "(" + unread + ")"}
            </button>
          )}
          <button className="account" onClick={account}>
            <UserRound />
            {member || "Sign in"}
          </button>
        </div>
      </nav>
      <div className="hero">
        <div className="pitch">
          <div className="eyebrow">
            <span /> A turn-based music game
          </div>
          <h1>
            Four strangers.
            <br />
            <i>One song.</i>
          </h1>
          <p>
            Get a random instrument. Add your part to an eight-bar loop, then pass
            it on. Come back to hear what everyone made together.
          </p>
          <DailyTheme />
        <div className="ctas">
            <button
              className="sun"
              onClick={() => location.assign("/multiplayer")}
            >
              Play with others <ArrowRight />
            </button>
            <button className="plain" onClick={practice}>
              <Headphones /> Solo studio
            </button>
          </div>
          <small>No musical experience needed. Take your turn anytime.</small>
        </div>
        <div className="deckwrap">
          <div className="deck">
            <div className="deckhead">
              <b>SS–04</b>
              <span>STEREO</span>
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
            <div className="platter">
              <div className={"vinyl " + (hit >= 0 ? "spinning" : "")}>
                <div
                  className="vinlabel"
                  style={{ background: colors[hit] || colors[0] }}
                >
                  <AudioWaveform />
                  <b>STRANGER</b>
                  <b>SOUNDS</b>
                  <em />
                  <small>04 • 120</small>
                </div>
              </div>
              <div className="tonearm">
                <div />
                <b />
                <i />
              </div>
              <div className="dial" />
              <div className="dial two" />
            </div>
            <div className="pads">
              {icons.map((Icon, i) => (
                <button
                  key={i}
                  style={{ background: colors[i] }}
                  aria-label={"Preview " + names[i]}
                  aria-pressed={hit === i}
                  onClick={() => {
                    setHit(i);
                    if (timer.current) clearTimeout(timer.current);
                    timer.current = setTimeout(() => setHit(-1), 800);
                    void audio.preview(i, [1, 33, 64, 69][i]);
                  }}
                >
                  <Icon />
                  <span>{names[i]}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="try">
            <Radio />
            Tap a pad to try the sound
          </div>
        </div>
      </div>
      <div className="footline">
        <button onClick={tour}>
          <Play />
          Try the interactive tutorial
        </button>
        <a href="/credits.txt" target="_blank">
          Sample credits <ArrowUpRight size={14} />
        </a>
      </div>
    </div>
  );
}
