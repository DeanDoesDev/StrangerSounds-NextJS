"use client";
import { createPortal } from "react-dom";
import { X, Film } from "lucide-react";
import "./videoPopup.css";
import { staged } from "./arrangement";
import { useState, useRef, useEffect } from "react";
import { colors, names, presets, audible, type Song } from "../store";
import Reveal from "./Reveal";
import { renderWav } from "../audio";
import { share } from "./share";
import { Play, Square, Download, Video, Share2 } from "lucide-react";
import "./show.css";
import "./community.css";
export type Release = {
  order?: number[];
  voting?: boolean;
  liked?: boolean;
  title: string;
  theme: string;
  genre: string;
  credits: { seat: number; alias: string; handle?: string }[];
  song: Song;
  place?: number;
  day?: string;
  room?: string;
};
function draw(
  canvas: HTMLCanvasElement,
  r: Release,
  time: number,
  cover = false,
  style = "Piano roll",
  caption = "",
) {
  const c = canvas.getContext("2d")!,
    s = r.song;
  const end = s.bars * 16,
    step = Math.min(end - 0.001, (time * s.bpm) / 15),
    bar = Math.floor(step / 16),
    pos = step % 16;
  const rect = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color: string,
  ) => {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  const text = (
    str: string,
    x: number,
    y: number,
    size: number,
    color = "#faf8f3",
    width = 934,
  ) => {
    c.font = "bold " + size + "px Arial";
    c.fillStyle = color;
    c.fillText(str, x, y, width);
  };
  const g = c.createLinearGradient(0, 0, 1080, canvas.height);
  g.addColorStop(0, "#16365e");
  g.addColorStop(0.42, "#101d30");
  g.addColorStop(1, "#080f1c");
  c.fillStyle = g;
  c.fillRect(0, 0, 1080, canvas.height);
  for (let j = 0; j < 12; j++) {
    c.strokeStyle = "#62afff12";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(965, 60, 80 + j * 32, 0, Math.PI * 2);
    c.stroke();
  }
  const top = cover ? 80 : 154;
  text(
    "ODDBAND    /    " +
      (r.place ? "ALBUM  #" + r.place : r.genre.toUpperCase()),
    74,
    top,
    32,
    colors[0],
  );
  const reveal = style === "Band reveal" && step < 128;
  const count = Math.floor(step / 32) + 1;
  const words = Array.from(
    caption && time < 2.4
      ? caption
      : reveal
        ? "Layer " + count + " · " + names[r.order?.[count - 1] ?? count - 1]
        : r.title,
  );
  let split = words.length;
  if (split > 20) {
    split = Math.ceil(split / 2);
    const space = words.slice(0, split + 5).lastIndexOf(" ");
    if (space > split - 6) split = space;
  }
  text(words.slice(0, split).join(""), 70, top + 103, 87);
  if (split < words.length)
    text(words.slice(split).join("").trim(), 70, top + 187, 82);
  text(
    [
      r.theme,
      s.bpm + " BPM",
      (style === "Band reveal" ? s.bars - 8 : s.bars) + " bars",
    ]
      .filter(Boolean)
      .join("   ·   "),
    75,
    top + 246,
    35,
    "#d2cddb",
  );
  const start = cover ? 380 : 462;
  s.tracks.forEach((tr, i) => {
    const y = start + i * (cover ? 158 : 289),
      tone = colors[i],
      artist = r.credits.find((x) => x.seat === i)?.alias || "Anonymous";
    if (reveal && (r.order?.indexOf(i) ?? i) >= count) {
      text(names[i] + "   /   Up next", 90, y + 52, 32, "#958ba8");
      return;
    }
    const notes = tr.notes.filter(
      (n) => cover || (n.step < (bar + 1) * 16 && n.step + n.length > bar * 16),
    );
    const pitches = Array.from(new Set(tr.notes.map((n) => n.pitch))).sort(
      (a, b) => (i ? b - a : a - b),
    );
    const live =
      !cover &&
      audible(s, i) &&
      notes.some((n) => n.step <= step && n.step + n.length > step);
    rect(64, y, 952, cover ? 145 : 267, 29, live ? tone + "27" : "#ffffff0b");
    text(names[i], 90, y + 52, 37, tone, 156);
    text(artist, 273, y + 52, 35, "#ffffff", cover ? 670 : 425);
    if (!cover)
      text(
        audible(s, i) ? presets[i][tr.preset] : "Muted",
        727,
        y + 51,
        26,
        "#c9c6d4",
        245,
      );
    if (!cover && style === "Vinyl") {
      c.save();
      c.translate(197, y + 155);
      c.rotate(time * 2);
      for (let j = 0; j < 9; j++) {
        c.beginPath();
        c.arc(0, 0, 92 - j * 7, 0, 7);
        c.fillStyle = j % 2 ? "#292734" : "#0f0e13";
        c.fill();
      }
      c.beginPath();
      c.arc(0, 0, live ? 39 : 31, 0, 7);
      c.fillStyle = tone;
      c.fill();
      rect(-6, -24, 12, 19, 4, "#181821");
      c.restore();
      for (const n of notes)
        rect(
          342 + Math.max(0, n.step - bar * 16) * 38,
          y + 205 - (pitches.indexOf(n.pitch) % 6) * 22,
          (Math.min((bar + 1) * 16, n.step + n.length) -
            Math.max(bar * 16, n.step)) *
            37,
          15,
          5,
          tone,
        );
      rect(342 + pos * 38, y + 77, 6, 155, 3, "#fff");
      return;
    }
    if (!cover && style === "Falling notes") {
      const width = 884 / Math.max(8, pitches.length);
      for (let j = 0; j < Math.max(8, pitches.length); j++)
        rect(92 + j * width, y + 204, width - 4, 39, 4, "#ebebf3");
      for (const n of tr.notes) {
        if (n.step + n.length < step || n.step > step + 8) continue;
        const x = 92 + pitches.indexOf(n.pitch) * width,
          dy = y + 204 - (n.step - step) * 16;
        const start = Math.max(y + 68, dy - n.length * 16);
        rect(
          x,
          start,
          width - 4,
          Math.max(1, Math.min(y + 204, dy) - start),
          4,
          tone,
        );
        if (n.step <= step && n.step + n.length > step)
          rect(x, y + 204, width - 4, 39, 4, tone);
      }
      return;
    }
    const x = 92,
      w = 888,
      h = cover ? 57 : 167,
      grid = y + 73;
    if (style !== "Minimal")
      for (let k = 0; k < 16; k++)
        rect(
          x + (w * k) / 16,
          grid,
          w / 16 - 4,
          h,
          6,
          k % 4 ? "#ffffff08" : "#ffffff13",
        );
    const dh = h / Math.max(5, pitches.length),
      factor = w / (cover ? end : 16);
    for (const n of notes) {
      const a = Math.max(0, n.step - (cover ? 0 : bar * 16)),
        b = Math.min(
          cover ? end : 16,
          n.step + n.length - (cover ? 0 : bar * 16),
        );
      if (style === "Neon") {
        c.shadowBlur = 24;
        c.shadowColor = tone;
      }
      const active = !cover && n.step <= step && step < n.step + n.length;
      const yy =
        grid +
        (pitches.indexOf(n.pitch) + Math.max(0, (5 - pitches.length) / 2)) * dh;
      c.globalAlpha =
        (audible(s, i) ? 1 : 0.3) * (0.46 + (0.54 * (n.velocity ?? 100)) / 100);
      rect(
        x + a * factor,
        yy,
        Math.max(2, (b - a) * factor - 4),
        Math.max(1.4, dh - 3),
        5,
        active ? "#fff" : tone,
      );
      c.globalAlpha = 1;
      c.shadowBlur = 0;
    }
    if (!cover) rect(x + (w * pos) / 16, grid - 5, 5, h + 10, 2, "white");
  });
  if (!cover) {
    text(
      reveal
        ? "INTRO  " + (bar + 1) + " / 8"
        : "BAR  " +
            (bar + 1 - (style === "Band reveal" ? 8 : 0)) +
            " / " +
            (s.bars - (style === "Band reveal" ? 8 : 0)),
      74,
      1685,
      32,
    );
    text("BEAT  " + (1 + Math.floor(pos / 4)), 818, 1685, 32, colors[0]);
    rect(74, 1715, 930, 11, 6, "#463f52");
    rect(74, 1715, (930 * step) / end, 11, 6, colors[0]);
  }
}
function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 120000);
}
export function VideoPopup({
  release,
  close,
  children,
  privacy,
}: {
  release: Release;
  close: () => void;
  children?: React.ReactNode;
  privacy?: string;
}) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = box.current!;
    const previous = document.body.style.overflow;
    const focus = document.activeElement;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = previous;
      if (focus instanceof HTMLElement && focus.isConnected)
        focus.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <dialog
      ref={box}
      className="oddVideo"
      aria-label="Video export"
      onKeyDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="ovHead">
        <span>
          <Film size={19} />
        </span>
        <div>
          <h2>Export video</h2>
          <p>Vertical · 1080 × 1920 · 30 fps</p>
        </div>
        <button type="button" onClick={close} aria-label="Close video export">
          <X size={19} />
        </button>
      </div>
      <Reel release={release} exporting privacy={privacy}>
        {children}
      </Reel>
    </dialog>,
    document.body,
  );
}
export default function Reel({
  release: r,
  exporting = false,
  children,
  privacy,
}: {
  release: Release;
  exporting?: boolean;
  children?: React.ReactNode;
  privacy?: string;
}) {
  const [popup, showPopup] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null),
    run = useRef(0),
    cancel = useRef(() => {});
  const [style, choose] = useState("Piano roll"),
    [caption, captionSet] = useState("");
  useEffect(() => {
    const url = new URL(location.href);
    if (!exporting && r.room && url.searchParams.get("reveal") === "1") {
      celebrate(true);
      url.searchParams.delete("reveal");
      history.replaceState(history.state, "", url);
    }
  }, [r.room, exporting]);
  const [isolated, solo] = useState(-1);
  const [party, celebrate] = useState(false);
  const skip = useRef(() => {});
  const [intro, setIntro] = useState(false);
  const view = () => (style === "Band reveal" ? staged(r) : r);
  const [mode, set] = useState(""),
    [error, fail] = useState(""),
    [result, video] = useState<Blob>(),
    [progress, progressTo] = useState(0);
  const [formats, setFormats] = useState<string[]>([]);
  const [format, setFormat] = useState("");
  useEffect(() => {
    if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported)
      return;
    const types = [
      "video/mp4;codecs=avc1.42E028,mp4a.40.2",
      "video/mp4",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    const supported = ["video/mp4", "video/webm"].flatMap((prefix) => {
      const match = types.find(
        (type) =>
          type.startsWith(prefix) && MediaRecorder.isTypeSupported(type),
      );
      return match ? [match] : [];
    });
    setFormats(supported);
    setFormat(supported[0] ?? "");
  }, []);
  const title =
    r.title.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 60) || "Oddband";
  useEffect(() => {
    draw(canvas.current!, view(), 0, false, style, caption);
    video(undefined);
    return () => {
      cancel.current();
      run.current++;
    };
  }, [r, style, caption]);
  async function start(record: boolean, normal = false, seat = -1) {
    if (mode && !normal) return;
    const id = ++run.current,
      screen = canvas.current!;
    solo(seat);
    fail("");
    setIntro(!normal && style === "Band reveal");
    set("Rendering audio…");
    if (record) video(undefined);
    progressTo(0);
    let frame = 0,
      rec: MediaRecorder | undefined,
      stream: MediaStream | undefined,
      ctx: AudioContext | undefined;
    function finish() {
      if (id !== run.current) return;
      run.current++;
      cancelAnimationFrame(frame);
      if (rec?.state === "recording") rec.stop();
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close();
      document.removeEventListener("visibilitychange", visibility);
      solo(-1);
      set("");
      draw(screen, view(), 0, false, style, caption);
    }
    const visibility = () => {
      if (document.hidden && record) {
        finish();
        fail("Export cancelled. Keep this tab visible while recording.");
      }
    };
    cancel.current = finish;
    try {
      if (
        record &&
        (!screen.captureStream || typeof MediaRecorder === "undefined")
      )
        throw Error("Use desktop Chrome or Edge for video export.");
      document.addEventListener("visibilitychange", visibility);
      ctx = new AudioContext();
      await ctx.resume();
      if (id !== run.current) return;
      const show = normal ? r : view();
      const wav = await renderWav(
        seat < 0
          ? show.song
          : {
              ...r.song,
              tracks: r.song.tracks.map((t, i) => ({
                ...t,
                mute: i !== seat,
                solo: i === seat,
              })),
            },
        !normal && style === "Band reveal"
          ? (r.order ?? [0, 1, 2, 3])
          : undefined,
      );
      if (id !== run.current) return;
      const buffer = await ctx.decodeAudioData(await wav.arrayBuffer());
      if (id !== run.current) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      let done = false;
      if (record) {
        const dest = ctx.createMediaStreamDestination();
        source.connect(dest);
        stream = screen.captureStream(30);
        stream.addTrack(dest.stream.getAudioTracks()[0]);
        const mimeType = format;
        if (!mimeType)
          throw Error("No video codec available. Try desktop Chrome.");
        const chunks: Blob[] = [];
        rec = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: 6500000,
          audioBitsPerSecond: 192000,
        });
        rec.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        rec.onstop = () => {
          if (done && id + 1 === run.current) {
            if (chunks.length) video(new Blob(chunks, { type: mimeType }));
            else fail("Empty video. Try another browser.");
          }
        };
        rec.onerror = () => {
          if (id === run.current) {
            finish();
            fail("Video encoder stopped. Try Chrome on desktop.");
          }
        };
        rec.start(1000);
      }
      const clock = ctx;
      let base = ctx.currentTime + 0.08;
      skip.current = () => {
        finish();
        void start(false, true);
      };
      source.onended = () => {
        done = true;
        finish();
      };
      set(record ? "Recording" : "Playing");
      source.start(base);
      function tick() {
        if (id !== run.current) return;
        const t = Math.max(0, clock.currentTime - base);
        draw(
          screen,
          show,
          t,
          false,
          normal ? "Piano roll" : style,
          normal ? "" : caption,
        );
        if (!normal && style === "Band reveal" && t >= 1920 / show.song.bpm)
          setIntro(false);
        progressTo(Math.floor((100 * t) / buffer.duration));
        frame = requestAnimationFrame(tick);
      }
      tick();
    } catch (e) {
      if (id === run.current) {
        finish();
        fail((e as Error).message || "Media unavailable.");
      }
    }
  }
  function artwork() {
    const cover = document.createElement("canvas");
    cover.width = cover.height = 1080;
    draw(cover, r, 0, true);
    cover.toBlob((b) => {
      if (b) save(b, title + ".png");
    });
  }
  return (
    <div className={exporting ? "ovContent" : "reel22"}>
      {popup && <VideoPopup release={r} close={() => showPopup(false)} />}
      {party && (
        <Reveal
          title={r.title}
          credits={r.credits}
          published
          room={r.room}
          close={() => celebrate(false)}
          song={r.song}
          order={r.order}
          exportVideo={() => {
            celebrate(false);
            showPopup(true);
          }}
        />
      )}
      <canvas
        width="1080"
        height="1920"
        ref={canvas}
        aria-label="Four tracks with timed notes and a moving playhead"
      />
      <div>
        {!exporting ? (
          <>
            <h1>{r.title}</h1>
            <p>
              {r.genre} · {r.song.bpm} BPM{r.theme && " · " + r.theme}
            </p>
            {mode === "Playing" && intro && (
              <button onClick={() => skip.current()}>Skip to full song</button>
            )}
            {r.room && <small>Tap an instrument to hear it alone.</small>}
            {r.credits.map((c) => (
              <div key={c.seat} className="ssRow">
                {r.room ? (
                  <button
                    aria-pressed={isolated === c.seat}
                    disabled={!!mode && mode !== "Playing"}
                    style={{
                      color: colors[c.seat],
                      padding: "7px 12px",
                      background: "#182b41",
                    }}
                    onClick={() => {
                      if (mode) cancel.current();
                      if (isolated !== c.seat) void start(false, true, c.seat);
                    }}
                  >
                    {isolated === c.seat ? "■" : "▶"} {names[c.seat]}
                  </button>
                ) : (
                  <b style={{ color: colors[c.seat] }}>{names[c.seat]}</b>
                )}
                {c.handle ? (
                  <a href={"/artist?name=" + c.handle}>@{c.handle}</a>
                ) : (
                  c.alias
                )}
              </div>
            ))}
          </>
        ) : (
          <>
            {children ?? <h3 title={r.title}>{r.title}</h3>}
            {privacy && <small className="ovPrivacy">{privacy}</small>}
            {mode === "Playing" && intro && (
              <button onClick={() => skip.current()}>Skip to full song</button>
            )}
            <div className="ovFields">
              <label>
                Visual style
                <select
                  aria-label="Visualizer"
                  value={style}
                  disabled={!!mode}
                  onChange={(e) => choose(e.target.value)}
                >
                  {[
                    "Piano roll",
                    "Band reveal",
                    "Vinyl",
                    "Falling notes",
                    "Neon",
                    "Minimal",
                  ].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Opening caption
                <select
                  aria-label="Opening caption"
                  disabled={!!mode}
                  value={caption}
                  onChange={(e) => captionSet(e.target.value)}
                >
                  <option value="">No opening caption</option>
                  {[
                    "I made a song with 3 strangers",
                    `We had ${r.song.bars} bars and one theme`,
                    "Nobody knew how it would end",
                    "I only made the bassline",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              {formats.length > 1 && (
                <label>
                  File format
                  <select
                    value={format}
                    disabled={!!mode}
                    onChange={(e) => {
                      setFormat(e.target.value);
                      video(undefined);
                    }}
                  >
                    {formats.map((m) => (
                      <option key={m} value={m}>
                        {m.startsWith("video/mp4") ? "MP4" : "WebM"}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <small className="ovLength">
                {Math.ceil(
                  ((r.song.bars + (style === "Band reveal" ? 8 : 0)) * 240) /
                    r.song.bpm,
                )}
                s + fade{" "}
                {format &&
                  " · " + (format.startsWith("video/mp4") ? "MP4" : "WebM")}
              </small>
            </div>
          </>
        )}
        <div
          className={exporting ? "ovActions" : "ssButtons"}
          style={{ marginTop: exporting ? 0 : 22 }}
        >
          {mode ? (
            <button className="sun" onClick={() => cancel.current()}>
              <Square />
              {mode} {progress}% · {mode === "Playing" ? "Stop" : "Cancel"}
            </button>
          ) : (
            <>
              <button onClick={() => start(false)}>
                <Play />
                Preview
              </button>
            </>
          )}
          {result && !mode && (
            <button
              className="sun"
              onClick={() =>
                save(
                  result,
                  title +
                    (result.type.startsWith("video/mp4") ? ".mp4" : ".webm"),
                )
              }
            >
              <Download />
              Save {result.type.startsWith("video/mp4") ? "MP4" : "WebM"}
            </button>
          )}
          {!mode && (
            <>
              <button
                className="sun"
                onClick={() => (exporting ? start(true) : showPopup(true))}
              >
                <Video />
                {result ? "Record again" : "Export video"}
              </button>
              {!exporting && r.room && (
                <button onClick={() => celebrate(true)}>Reveal song</button>
              )}
              <button
                className={exporting ? "ovCover" : undefined}
                onClick={artwork}
              >
                <Download />
                Cover PNG
              </button>
            </>
          )}{" "}
          {!exporting && r.room && !mode && (
            <button
              onClick={() =>
                share(
                  r.title + (r.place ? " · Daily album #" + r.place : ""),
                  "/listen?id=" + r.room,
                )
              }
            >
              <Share2 />
              Share
            </button>
          )}
        </div>
        {exporting && !mode && !result && (
          <p>
            Keep this tab visible during export. Save your video when it’s
            ready.
          </p>
        )}
        {result && !mode && (
          <p role="status">
            Video ready. Save it before changing your settings.
          </p>
        )}
        {mode === "Recording" && (
          <p>Keep this tab open until the video is ready to save.</p>
        )}
        {error && <p role="alert">{error}</p>}
        {!exporting && r.place && (
          <a href={"/discover?day=" + r.day}>Daily album · #{r.place}</a>
        )}
      </div>
    </div>
  );
}
