"use client";
import { useRef, useEffect, type ReactNode } from "react";
import { NotificationBell } from "./Notifications";
import { colors } from "../store";
import { ChevronDown, Menu } from "lucide-react";
export function More({
  label,
  children,
  icon = false,
  title,
}: {
  label: string;
  children: ReactNode;
  icon?: boolean;
  title?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const dismiss = (e: Event) => {
      if (el.open && !el.contains(e.target as Node)) el.open = false;
    };
    const close = () => {
      el.open = false;
    };
    window.addEventListener("resize", close);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      window.removeEventListener("resize", close);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);
  return (
    <details
      className="pMore"
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.currentTarget.open = false;
          e.currentTarget.querySelector("summary")?.focus();
        }
        e.stopPropagation();
      }}
      onToggle={(e) => {
        const el = e.currentTarget;
        if (!el.open) return;
        const box = el.getBoundingClientRect();
        const shift = Math.max(
          0,
          Math.min(222, window.innerWidth - 24) + 10 - box.right,
        );
        el.style.setProperty("--nudge", shift + "px");
        el.classList.toggle(
          "toTop",
          innerHeight - box.bottom < 280 && box.top > innerHeight / 2,
        );
      }}
    >
      <summary aria-label={title || label}>
        {icon ? <Menu /> : label}
        {!icon && <ChevronDown />}
      </summary>
      <div
        className="pList"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("button,a") && ref.current)
            ref.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}
export function Nav({
  page,
  account,
  unread = 0,
}: {
  page: string;
  account?: ReactNode;
  unread?: number;
}) {
  const links = [
    ["/dashboard", "Home"],
    ["/bands", "My bands"],
    ["/songs", "My songs"],
    ["/discover", "Discover"],
  ];
  const link = ([href, label]: string[]) => (
    <a key={href} href={href} aria-current={page === href ? "page" : undefined}>
      {label}
      {href === "/bands" && unread > 0 && <b>{unread}</b>}
    </a>
  );
  return (
    <nav className="pNav" aria-label="Main">
      <a className="brand" href="/">
        <span />
        Oddband
      </a>
      <div className="pMain">{links.map(link)}</div>
      <div className="pEnd">
        <NotificationBell />
        {account}
        <More icon label="Menu">
          <div className="pMobile">{links.map(link)}</div>
          {[
            ["/notifications", "Notifications"],
            ["/artist", "Artist profile"],
            ["/feed", "Song feed"],
            ["/feed?tab=Saved", "Favourites"],
            ["/discover?day=album", "Albums"],
            ["/invite", "Private band"],
            ["/tutorial", "How to play"],
            ["/feedback", "Send feedback"],
            ["/credits.txt", "Sample credits"],
          ].map(link)}
        </More>
      </div>
    </nav>
  );
}
// Decorative waveform envelopes, independent of the audio engine.
const envelopes = [
  [1, 0, 0.3, 0, 0.7, 0, 0.25, 0.65, 1, 0, 0.4, 0, 0.8, 0, 0.25, 0.35],
  [
    0.85, 0.5, 0, 0.4, 0.8, 0.65, 0.25, 0, 0.95, 0.5, 0.2, 0.6, 0.8, 0.5, 0,
    0.4,
  ],
  [0.75, 0.6, 0.4, 0.2, 0, 0.8, 0.6, 0.4, 0.3, 0.2, 0.8, 0.5, 0.4, 0, 0.7, 0.5],
  [0, 0, 0.6, 0.85, 0.3, 0, 0.5, 0.7, 0, 0.5, 0.9, 0.45, 0.2, 0.7, 0.4, 0],
];
export function BandArt({ active = -1 }: { active?: number }) {
  return (
    <svg className="pArt" viewBox="0 0 460 262" aria-hidden="true">
      <rect
        x="1"
        y="1"
        width="458"
        height="260"
        rx="12"
        fill="#0f1c2e"
        stroke="#2c4665"
      />
      {Array.from({ length: 16 }, (_, i) => (
        <g key={i}>
          {i % 4 === 0 && (
            <text
              x={20 + i * 26}
              y="23"
              fontSize="11"
              fontFamily="monospace"
              fill="#a0b5ce"
            >
              0{i / 4 + 1}
            </text>
          )}
          <path
            d={`M${20 + i * 26} 29v217`}
            stroke={i % 4 ? "#172942" : "#2b4360"}
          />
        </g>
      ))}
      {envelopes.map((lane, row) => (
        <g
          key={row}
          transform={`translate(20 ${58 + 54 * row})`}
          fill={colors[row]}
          opacity={active === -1 || active === row ? 1 : 0.27}
        >
          <rect
            y="-23"
            width="416"
            height="46"
            rx="4"
            opacity={active === row ? 0.26 : 0.09}
          />
          <path d="M0 0H416" stroke={colors[row]} opacity=".48" />
          <path
            stroke={colors[row]}
            strokeWidth="1.8"
            strokeLinecap="round"
            d={Array.from({ length: 160 }, (_, j) => {
              const peak = lane[Math.floor(j / 10)];
              const decay = 1 - (j % 10) * (row === 0 ? 0.105 : 0.045);
              const h =
                1 +
                Math.round(
                  20 *
                    peak *
                    decay *
                    (0.52 + 0.48 * Math.abs(Math.sin(j * 31 + row * 11 + 1))),
                );
              return `M${(1.9 + j * 2.6).toFixed(1)} -${h}v${2 * h}`;
            }).join("")}
          />
        </g>
      ))}
      <path d="M271 14h12v7l-6 6-6-6Z" fill="#eaf5ff" />
      <path d="M277 23V246" stroke="#eaf5ff" strokeWidth="1.5" />
    </svg>
  );
}
