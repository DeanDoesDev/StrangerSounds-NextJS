"use client";
import { useRef, useEffect, type ReactNode } from "react";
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
        StrangerSounds
      </a>
      <div className="pMain">{links.map(link)}</div>
      <div className="pEnd">
        {account}
        <More icon label="Menu">
          <div className="pMobile">{links.map(link)}</div>
          {[
            ["/artist", "Artist profile"],
            ["/feed", "Song feed"],
            ["/feed?tab=Saved", "Saved records"],
            ["/discover?day=album", "Albums"],
            ["/invite", "Private band"],
            ["/tutorial", "How to play"],
          ].map(link)}
        </More>
      </div>
    </nav>
  );
}
export function BandArt() {
  return (
    <img
      className="pArt"
      src="/pocket/band.webp"
      alt=""
      width="1536"
      height="1024"
      fetchPriority="high"
    />
  );
}
