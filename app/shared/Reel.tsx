"use client";
import { useState, useRef, useEffect } from "react";
import { colors, names, presets, audible, type Song } from "../store";
import { renderWav } from "../audio";
import { share } from "./share";
import { Play, Square, Download, Video, Share2 } from "lucide-react";
import "./show.css";
export type Release = {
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
  g.addColorStop(0, "#30263e");
  g.addColorStop(0.42, "#17151f");
  g.addColorStop(1, "#0e1016");
  c.fillStyle = g;
  c.fillRect(0, 0, 1080, canvas.height);
  for (let j = 0; j < 12; j++) {
    c.strokeStyle = "#cfa2ff12";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(965, 60, 80 + j * 32, 0, Math.PI * 2);
    c.stroke();
  }
  const top = cover ? 80 : 154;
  text(
    "STRANGERSOUNDS    /    " +
      (r.place ? "ALBUM  #" + r.place : r.genre.toUpperCase()),
    74,
    top,
    32,
    colors[0],
  );
  const words = Array.from(r.title);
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
    [r.theme, s.bpm + " BPM", s.bars + " bars"].filter(Boolean).join("   ·   "),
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
    const x = 92,
      w = 888,
      h = cover ? 57 : 167,
      grid = y + 73;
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
    }
    if (!cover) rect(x + (w * pos) / 16, grid - 5, 5, h + 10, 2, "white");
  });
  if (!cover) {
    text("BAR  " + (bar + 1) + " / " + s.bars, 74, 1685, 32);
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
export default function Reel({ release: r }: { release: Release }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    run = useRef(0),
    cancel = useRef(() => {});
  const [mode, set] = useState(""),
    [error, fail] = useState(""),
    [result, video] = useState<Blob>(),
    [progress, progressTo] = useState(0);
  const title =
    r.title.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 60) || "StrangerSounds";
  useEffect(() => {
    draw(canvas.current!, r, 0);
    video(undefined);
    return () => cancel.current();
  }, [r]);
  async function start(record: boolean) {
    const id = ++run.current,
      screen = canvas.current!;
    fail("");
    set("Rendering audio…");
    video(undefined);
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
      set("");
      draw(screen, r, 0);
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
      const wav = await renderWav(r.song);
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
        const mimeType = [
          "video/mp4;codecs=avc1.42E028,mp4a.40.2",
          "video/webm;codecs=vp8,opus",
          "video/mp4",
          "video/webm",
        ].find((v) => MediaRecorder.isTypeSupported(v));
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
      const clock = ctx,
        base = ctx.currentTime + 0.08;
      source.onended = () => {
        done = true;
        finish();
      };
      set(record ? "Recording" : "Playing");
      source.start(base);
      function tick() {
        if (id !== run.current) return;
        const t = Math.max(0, clock.currentTime - base);
        draw(screen, r, t);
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
    <div className="reel22">
      <canvas
        width="1080"
        height="1920"
        ref={canvas}
        aria-label="Four tracks with timed notes and a moving playhead"
      />
      <div>
        <h1>{r.title}</h1>
        <p>
          {r.genre} · {r.song.bpm} BPM · {r.theme}
        </p>
        {r.credits.map((c) => (
          <div key={c.seat} className="ssRow">
            <b style={{ color: colors[c.seat] }}>{names[c.seat]}</b>
            {c.handle ? (
              <a href={"/artist?name=" + c.handle}>@{c.handle} ↗</a>
            ) : (
              c.alias
            )}
          </div>
        ))}
        <div className="ssButtons" style={{ marginTop: 22 }}>
          {mode ? (
            <button className="sun" onClick={() => cancel.current()}>
              <Square />
              {mode} {progress}% · Stop
            </button>
          ) : (
            <>
              <button className="sun" onClick={() => start(false)}>
                <Play />
                Watch
              </button>
              <button onClick={() => start(true)}>
                <Video />
                Export video
              </button>
            </>
          )}
          {result && (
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
              Save video
            </button>
          )}
          <button onClick={artwork}>
            <Download />
            Cover PNG
          </button>
          {r.room && (
            <button
              onClick={() =>
                share(r.title + (r.place ? " · Daily album #" + r.place : ""))
              }
            >
              <Share2 />
              Share
            </button>
          )}
        </div>
        <p>
          1080 × 1920 · Export plays the song once. Stay on this tab until the
          download button appears. MP4 when supported, otherwise WebM.
        </p>
        {error && <p role="alert">{error}</p>}
        {r.place && (
          <a href={"/discover?day=" + r.day}>Daily album · #{r.place} ↗</a>
        )}
      </div>
    </div>
  );
}
