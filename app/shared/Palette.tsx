"use client";
import { useEffect, useState } from "react";
import { presets, names } from "../store";
import { previewSound } from "../audio";
import { Play, Star, X } from "lucide-react";
export default function Palette({
  idx,
  preset,
  pick,
  close,
}: {
  idx: number;
  preset: number;
  pick?: (id: number) => void;
  close: () => void;
}) {
  const [stars, set] = useState<string[]>([]),
    [warn, fail] = useState("");
  useEffect(() => {
    try {
      set(JSON.parse(localStorage.getItem("ss:stars") || "[]"));
    } catch {}
  }, []);
  return (
    <div
      className="veil"
      style={{ zIndex: 1200 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="palette23" role="dialog" aria-label="Sound browser">
        <button onClick={close} style={{ float: "right" }}>
          <X /> Close
        </button>
        <h2>{names[idx]} sounds</h2>
        <p>
          {pick
            ? "Preview a sound, then choose its name to use it."
            : "Your band sound is locked. Preview the others here."}
        </p>
        {warn}
        {presets[idx]
          .map((name, id) => ({ name, id, key: idx + "-" + id }))
          .sort((a, b) => +stars.includes(b.key) - +stars.includes(a.key))
          .map(({ name, id, key }) => {
            const tone =
              /jazz|soft|velvet|cloud|dust|flute|finger|brush|mute|nylon|upright|horn|warm/i.test(
                name,
              )
                ? "Warm and mellow"
                : /fuzz|industrial|slap|pick|rock|metal|pulse|aggressive|trumpet/i.test(
                      name,
                    )
                  ? "Punchy attack"
                  : /bell|bright|glass|box|harpsi|banjo|toy/i.test(name)
                    ? "Bright and crisp"
                    : "Balanced and clear";
            return (
              <div key={key}>
                <button
                  aria-label={"Preview " + name}
                  onClick={() =>
                    previewSound(idx, id).catch(() =>
                      fail("Audio unavailable."),
                    )
                  }
                >
                  <Play />
                </button>
                <button
                  disabled={!pick}
                  aria-pressed={preset === id}
                  onClick={() => pick?.(id)}
                >
                  {name}
                  <small>
                    {tone} ·{" "}
                    {(idx === 0 && id < 3) ||
                    (idx > 0 && idx < 3 && id > 0 && id < 3)
                      ? "Synth"
                      : "Sampled"}
                  </small>
                </button>
                <button
                  aria-label={"Favorite " + name}
                  aria-pressed={stars.includes(key)}
                  onClick={() => {
                    const next = stars.includes(key)
                      ? stars.filter((v) => v !== key)
                      : [...stars, key];
                    set(next);
                    try {
                      localStorage.setItem("ss:stars", JSON.stringify(next));
                    } catch {}
                  }}
                >
                  <Star />
                </button>
              </div>
            );
          })}
      </div>
    </div>
  );
}
