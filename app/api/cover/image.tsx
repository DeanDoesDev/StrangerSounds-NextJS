import { ImageResponse } from "next/og";
export function cover(
  row: { title: string; genre: string; credits: string; bpm: number },
  id: string,
) {
  const colors = ["#74baff", "#68e4c8", "#b1a3fc", "#ffab69"];
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "#091324",
        color: "#edf5ff",
        display: "flex",
        flexDirection: "column",
        padding: 60,
        justifyContent: "space-between",
      }}
    >
      <div style={{ display: "flex", fontSize: 34, color: colors[0] }}>
        StrangerSounds · {row.genre} · {row.bpm} BPM
      </div>
      <div
        style={{
          display: "flex",
          fontSize: row.title.length > 32 ? 46 : 72,
          wordBreak: "break-all",
        }}
      >
        {row.title}
      </div>
      <div style={{ display: "flex", alignItems: "center", height: 132 }}>
        {Array.from({ length: 48 }, (_, i) => (
          <div
            key={i}
            style={{
              width: 15,
              marginRight: 7,
              borderRadius: 9,
              height: 18 + ((id.charCodeAt(i % id.length) * 17 + i * 5) % 110),
              background: colors[Math.floor(i / 12)],
            }}
          />
        ))}
      </div>
      <div style={{ display: "flex" }}>
        {JSON.parse(row.credits).map((c: { seat: number; alias: string }) => (
          <div
            key={c.seat}
            style={{
              display: "flex",
              flexDirection: "column",
              width: 270,
              paddingRight: 14,
              fontSize: 22,
              wordBreak: "break-all",
            }}
          >
            <span style={{ color: colors[c.seat] }}>
              {["Drums", "Bass", "Piano", "Lead"][c.seat]}
            </span>
            <span>{c.alias}</span>
          </div>
        ))}
      </div>
    </div>,
    { width: 1200, height: 630, headers: { "Cache-Control": "no-store" } },
  );
}
