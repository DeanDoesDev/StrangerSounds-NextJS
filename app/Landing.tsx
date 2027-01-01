"use client";
import { More, BandArt } from "./shared/Pocket";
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
          <button
            className="find25"
            onClick={() => location.assign("/discover")}
          >
            Discover
          </button>
          <button className="tour25" onClick={tour}>
            How to play
          </button>
          <button className="account" onClick={account}>
            <UserRound />
            {member || "Sign in"}
          </button>
          <div className="compact25">
            <More icon label="Menu">
              <a href="/discover">Discover</a>
              <a href="/solo">Solo studio</a>
              <button onClick={tour}>How to play</button>
            </More>
          </div>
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
            We give you one instrument. Tap squares to add sounds, then pass the
            song on. Everyone takes a turn in their own time.
          </p>
          <DailyTheme />
          <div className="ctas">
            <button
              className="sun"
              onClick={() => location.assign("/multiplayer")}
            >
              Join a band <ArrowRight />
            </button>
            <button className="plain" onClick={tour}>
              <Play /> Try a beat
            </button>
          </div>
          <small className="quick34">
            Try a beat without signing up · No experience needed
          </small>
        </div>
        <div className="deckwrap">
          <div className="demo25">
            <BandArt active={hit} />
            <div className="pads">
              {icons.map((Icon, i) => (
                <button
                  key={i}
                  style={{ "--track": colors[i] } as React.CSSProperties}
                  aria-label={"Preview " + names[i]}
                  aria-pressed={hit === i}
                  onClick={() => {
                    setHit(i);
                    if (timer.current) clearTimeout(timer.current);
                    timer.current = setTimeout(() => setHit(-1), 800);
                    void audio
                      .preview(i, [1, 33, 64, 69][i])
                      .catch(() => setHit(-1));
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
            Tap an instrument to hear it
          </div>
        </div>
      </div>
      <div className="footline">
        <button onClick={practice}>
          <Headphones />
          Make music solo
        </button>
        <a href="/credits.txt" target="_blank">
          Sample credits <ArrowUpRight size={14} />
        </a>
      </div>
    </div>
  );
}
