// A consistent record sleeve for each edition, including its archive thumbnail.
export function Sleeve({ day, mini = false }: { day: string; mini?: boolean }) {
  const n = Math.floor(Date.parse(day + "T12:00Z") / 86400000);
  const [paper, ink, accent] = [
    ["#80baff", "#113360", "#e1ffbd"],
    ["#7ce1d3", "#102348", "#ffe4a1"],
    ["#b6c7ff", "#232859", "#ffb188"],
    ["#ace4ff", "#153250", "#54deb1"],
  ][Math.abs(n) % 4];
  const phase = n % 37;
  return (
    <svg
      className={mini ? "miniSleeve" : "albumSleeve"}
      viewBox="0 0 240 240"
      role="img"
      aria-label={"StrangerSounds record sleeve for " + day}
    >
      <rect width="240" height="240" fill={paper} />
      <circle cx="120" cy="120" r="88" fill={ink} />
      {[44, 50, 56, 62, 68, 74, 80].map((r) => (
        <circle
          key={r}
          cx="120"
          cy="120"
          r={r}
          fill="none"
          stroke={paper}
          opacity=".28"
        />
      ))}
      <g
        transform={"rotate(" + (((phase * 7) % 52) - 26) + " 120 120)"}
        fill={accent}
      >
        {Array.from({ length: 27 }, (_, i) => {
          const h =
            10 +
            Math.abs(
              Math.sin(phase + i * 0.69) * Math.cos(phase * 0.4 + i * 0.22),
            ) *
              105;
          return (
            <rect
              key={i}
              x={13 + i * 8}
              y={120 - h / 2}
              rx="3"
              width="6"
              height={h}
            />
          );
        })}
      </g>
      <circle
        cx="120"
        cy="120"
        r="28"
        fill={paper}
        stroke={ink}
        strokeWidth="4"
      />
      <circle cx="120" cy="120" r="6" fill={ink} />
      {!mini && (
        <g
          fontFamily="monospace"
          fontWeight="bold"
          fill={ink}
          fontSize="11"
          letterSpacing="1"
        >
          <text x="13" y="20">
            STRANGER SOUNDS
          </text>
          <text x="13" y="228">
            SS / {day.replaceAll("-", "")}
          </text>
          <text x="226" textAnchor="end" y="228">
            STEREO
          </text>
        </g>
      )}
    </svg>
  );
}
