"use client";
import { useState, useEffect, useRef } from "react";
import { createAuthClient } from "better-auth/client";
import {
  ArrowRight,
  AudioWaveform,
  Headphones,
  Play,
  Pause,
  ArrowUpRight,
  UserRound,
  X,
  Drum,
  Guitar,
  Piano,
  Radio,
  Bell,
  Check,
} from "lucide-react";
import { colors, names } from "./store";
import * as audio from "./audio";
export const authClient = createAuthClient();
const icons = [Drum, AudioWaveform, Piano, Guitar];
export function Welcome({
  join,
  practice,
  tour,
  member,
  inbox,
  account,
}: {
  join: () => void;
  practice: () => void;
  tour: () => void;
  member?: string;
  inbox: number;
  account: () => void;
}) {
  const [hit, setHit] = useState(-1);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  return (
    <div className="cover">
      <nav>
        <div className="brand">
          <span>
            <AudioWaveform />
          </span>
          StrangerSounds
        </div>
        <div className="links">
          <button onClick={tour}>How to play</button>
          {member && (
            <button onClick={join}>
              <Bell />
              My bands {inbox > 0 && "(" + inbox + ")"}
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
            Get a random instrument. Add your part to a four-bar loop, then pass
            it on. Come back to hear what everyone made together.
          </p>
          <div className="ctas">
            <button className="sun" onClick={join}>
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
          Try the 30-second tutorial
        </button>
        <a href="/credits.txt" target="_blank">
          Sample credits <ArrowUpRight size={14} />
        </a>
      </div>
    </div>
  );
}
export function Login({
  member,
  close,
  complete,
  signup,
}: {
  member?: string;
  close: () => void;
  complete: () => void;
  signup: boolean;
}) {
  const [mail, setMail] = useState(false),
    [reset, forgot] = useState(false),
    [info, note] = useState("");
  const token = new URLSearchParams(location.search).get("token");
  const [create, setCreate] = useState(signup),
    [pending, setPending] = useState(false),
    [error, err] = useState(""),
    [google, enable] = useState(false);
  useEffect(() => {
    fetch("/api/options")
      .then((r) => r.json())
      .then((o) => {
        enable(o.google);
        setMail(o.mail);
      })
      .catch(() => {});
  }, []);
  return (
    <div className="veil">
      <div className="lobby" role="dialog" aria-label="Account">
        <button className="close" onClick={close}>
          <X />
        </button>
        {member ? (
          <>
            <h2>Your account</h2>
            <p>{member}</p>
            <button
              onClick={async () => {
                await authClient.signOut();
                location.assign("/");
              }}
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            <h2>
              {token
                ? "Choose a password"
                : reset
                  ? "Reset password"
                  : create
                    ? "Join StrangerSounds"
                    : "Welcome back"}
            </h2>
            <p>
              {token
                ? "Enter a new password for your account."
                : reset
                  ? "Enter your email to request a reset link."
                  : create
                    ? "Create an account to save your turn and hear the finished song."
                    : "Sign in to resume your turn or check your bands."}
            </p>
            <form
              className="access"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const email = String(form.get("email")).trim(),
                  password = String(form.get("password"));
                err("");
                setPending(true);
                try {
                  if (token) {
                    const r = await authClient.resetPassword({
                      token,
                      newPassword: password,
                    });
                    if (r.error)
                      err(
                        "This link is invalid or expired. Request another link.",
                      );
                    else location.assign("/bands");
                    return;
                  }
                  if (reset) {
                    const r = await authClient.requestPasswordReset({
                      email,
                      redirectTo: location.origin + "/",
                    });
                    if (r.error)
                      err("Unable to request a reset. Please try again later.");
                    else
                      note(
                        "If the account exists, a reset link will arrive by email.",
                      );
                    return;
                  }
                  const result = create
                    ? await authClient.signUp.email({
                        email,
                        password,
                        callbackURL:
                          location.origin + (location.search || "/bands"),
                        name: email.split("@")[0].slice(0, 44),
                      })
                    : await authClient.signIn.email({ email, password });
                  if (result.error)
                    err(
                      result.error.message ||
                        "Could not sign in. Check your details.",
                    );
                  else if (create && mail)
                    note(
                      "Check your inbox and verify your email to start playing.",
                    );
                  else complete();
                } catch {
                  err("Could not reach the server. Please retry.");
                } finally {
                  setPending(false);
                }
              }}
            >
              {!token && (
                <label>
                  Email
                  <input
                    required
                    autoComplete="email"
                    type="email"
                    name="email"
                    placeholder="you@example.com"
                  />
                </label>
              )}
              {!reset && (
                <label>
                  Password
                  <input
                    required
                    type="password"
                    autoComplete={create ? "new-password" : "current-password"}
                    name="password"
                    placeholder="10 or more characters"
                    minLength={10}
                    maxLength={128}
                  />
                </label>
              )}
              {info && <p role="status">{info}</p>}
              {error && (
                <p className="warn" role="alert">
                  {error}
                </p>
              )}
              <button className="gold" disabled={pending}>
                {pending
                  ? "Connecting…"
                  : token
                    ? "Update password"
                    : reset
                      ? "Send reset link"
                      : create
                        ? "Create account"
                        : "Sign in"}{" "}
                <ArrowRight />
              </button>
            </form>
            {mail && !create && !token && (
              <button
                onClick={() => {
                  forgot(!reset);
                  note("");
                  err("");
                }}
              >
                {reset ? "Back to sign in" : "Forgot password?"}
              </button>
            )}
            {google && !reset && !token && (
              <button
                onClick={() =>
                  authClient.signIn.social({
                    provider: "google",
                    callbackURL:
                      location.origin + (location.search || "/bands"),
                  })
                }
              >
                Continue with Google
              </button>
            )}
            <button
              hidden={!!token || reset}
              style={{ display: token || reset ? "none" : "flex" }}
              className="textlink"
              onClick={() => {
                note("");
                setCreate(!create);
                err("");
              }}
            >
              {create
                ? "Already registered? Sign in"
                : "New here? Create an account"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
export function Tutorial({
  close,
  finish,
}: {
  close: () => void;
  finish: () => void;
}) {
  const [phase, next] = useState(0),
    [beat, set] = useState([
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
    ]),
    [step, seek] = useState(-1);
  const [playing, run] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  function stop() {
    if (timer.current) clearInterval(timer.current);
    seek(-1);
    run(false);
  }
  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );
  async function play() {
    if (playing) {
      stop();
      return;
    }
    run(true);
    const rack = await audio.ready();
    let j = 0;
    function tick() {
      const n = j++ % 8;
      seek(n);
      if (beat[n]) rack.play(0, 0, rack.c.currentTime, 0.15, 0);
      if (n === 2 || n === 6) rack.play(0, 1, rack.c.currentTime, 0.15, 0);
      if (j === 8) next(2);
    }
    tick();
    timer.current = setInterval(tick, 250);
  }
  return (
    <div className="veil">
      <div
        className="lobby lesson"
        role="dialog"
        aria-label="Practice tutorial"
      >
        <button className="close" onClick={close}>
          <X />
        </button>
        <div className="eyebrow">Practice · {phase + 1} / 3</div>
        <h2>{["Place a kick", "Hear the loop", "Pass it on"][phase]}</h2>
        <p>
          {
            [
              "Tap an empty pad on the kick row. The snare belongs to another player, so it stays locked.",
              "Play the loop once. In the studio, drag across pads to draw a run of drums or hold a longer note.",
              "In a band you get one instrument and four bars. Submit locks your part. Find the finished song in My bands after all four turns.",
            ][phase]
          }
        </p>
        {["Kick", "Snare"].map((name, i) => (
          <div key={name} className="practiceRow">
            <strong>{name}</strong>
            {beat.map((flag, j) => (
              <button
                key={j}
                aria-label={name + " " + (j + 1)}
                disabled={!!i || playing}
                className={step === j ? "cursor" : ""}
                style={{
                  background: (i ? j === 2 || j === 6 : flag)
                    ? colors[i]
                    : "#393b42",
                }}
                onClick={() => {
                  const copy = [...beat];
                  copy[j] = !flag;
                  set(copy);
                  next(copy.some(Boolean) ? 1 : 0);
                  if (!flag) void audio.preview(0, 0);
                }}
              />
            ))}
          </div>
        ))}
        {phase < 2 ? (
          <button className="gold" disabled={!phase} onClick={play}>
            {playing ? <Pause /> : <Play />} {playing ? "Pause" : "Play loop"}
          </button>
        ) : (
          <button className="gold" onClick={finish}>
            Finish practice <Check />
          </button>
        )}
        <small>This exercise won’t change your music.</small>
      </div>
    </div>
  );
}
export function Report({
  items,
  send,
  close,
}: {
  items: number[];
  send: (seat: number, reason: string) => Promise<void>;
  close: () => void;
}) {
  const [error, err] = useState(""),
    [done, set] = useState(false);
  return (
    <div className="veil">
      <div className="lobby" role="dialog">
        <button className="close" onClick={close}>
          <X />
        </button>
        <h2>Report a track</h2>
        {done ? (
          <p>
            Report received for review. You can mute the instrument in the
            mixer.
          </p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              try {
                await send(
                  Number(form.get("instrument")),
                  String(form.get("reason")),
                );
                set(true);
              } catch (e) {
                err((e as Error).message);
              }
            }}
          >
            <p>Choose a submitted part. One report per song per account.</p>
            <select
              className="reportselect"
              name="instrument"
              aria-label="Track"
            >
              {items.map((i) => (
                <option key={i} value={i}>
                  {names[i]}
                </option>
              ))}
            </select>
            <select className="reportselect" name="reason" aria-label="Reason">
              <option>Spam</option>
              <option>Disruptive audio</option>
              <option>Rights concern</option>
            </select>
            {error && <p>{error}</p>}
            <button className="gold">Send report</button>
          </form>
        )}
      </div>
    </div>
  );
}
