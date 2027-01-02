"use client";
import { useState, useRef, useEffect } from "react";
import {
  call,
  RevisionConflict,
  songURL,
  TurnExpired,
  type Band,
} from "../shared/bandClient";
import { useStudio, current, initial, type Song } from "../store";

// This hook owns the server draft and lease. Solo saves never pass through here.
function partAt(i: number) {
  const t = current().tracks[i];
  return {
    notes: t.notes,
    swing: t.swing,
    volume: t.volume,
    reverb: t.reverb,
    delay: t.delay,
    preset: t.preset,
    roundRobin: t.roundRobin,
    linked: t.linked,
  };
}
function reset(song: Song) {
  useStudio.setState({ song, back: [], forward: [] });
}

export function useBandSession(member: string | undefined) {
  const [submitted, showSubmitted] = useState("");
  const [idx, select] = useState(0);

  const [room, setRoom] = useState<string | null>(null);
  const [band, setBand] = useState<Band | null>(null);

  const [error, report] = useState(""),
    [loading, busy] = useState(false),
    [status, statusSet] = useState("");
  const active = useRef<Band | null>(null),
    inFlight = useRef(false),
    last = useRef(""),
    renew = useRef(0);
  // A tab can reload between the note gesture and its debounced save.
  // Scope the checkpoint to the server lease, never the seat or room alone.
  const attempt = useRef<{ nonce: string; snapshot: string } | null>(null);
  function checkpoint(b: Band, clear = false) {
    if (!b.lease || b.mine < 0) return;
    const key = "turn:" + b.lease;
    try {
      if (clear || b.locked) return sessionStorage.removeItem(key);
      const snapshot = JSON.stringify(partAt(b.mine));
      if (snapshot === last.current && !attempt.current)
        sessionStorage.removeItem(key);
      else
        sessionStorage.setItem(
          key,
          JSON.stringify({ rev: b.rev, snapshot, attempt: attempt.current }),
        );
    } catch {
      /* The unload guard still protects storage-disabled browsers. */
    }
  }
  function restore(b: Band) {
    attempt.current = null;
    if (b.locked) return;
    try {
      const saved = JSON.parse(
        sessionStorage.getItem("turn:" + b.lease) || "null",
      );
      if (!saved) return;
      if (saved.rev === b.rev) attempt.current = saved.attempt;
      else if (
        saved.rev + 1 !== b.rev ||
        !b.receipt ||
        saved.attempt?.nonce !== b.receipt
      ) {
        report(
          "A newer draft was saved in another tab. Showing the server version.",
        );
        return;
      } else if (saved.snapshot === saved.attempt.snapshot) {
        checkpoint(b, true);
        return;
      }
      const part = JSON.parse(saved.snapshot);
      if (!Array.isArray(part.notes)) return;
      const song = structuredClone(current());
      Object.assign(song.tracks[b.mine], part);
      reset(song);
    } catch {
      /* Ignore unreadable checkpoints. */
    }
  }
  const activity = useRef(0);
  const [expired, expire] = useState(false);
  const [seconds, tick] = useState<number | null>(null);
  const [checking, check] = useState(false);
  const [renewing, extending] = useState(false);
  const pending = useRef(false);
  const endTurn = () => {
    if (active.current) checkpoint(active.current, true);
    active.current = null;
    expire(true);
    ask("");
    report("");
    busy(false);
    check(false);
  };
  function updateClock(b: Band) {
    const left =
      b.deadline && !b.locked
        ? Math.max(0, Math.ceil((b.deadline - Date.now()) / 1000))
        : null;
    tick(left !== null && left <= 300 ? left : null);
    return left;
  }
  const [confirm, ask] = useState("");
  useEffect(() => {
    function touch() {
      const b = active.current;
      if (!b?.deadline || b.locked || document.hidden || b.deadline <= Date.now()) return;
      if (b.deadline - Date.now() <= 120000 && confirm !== "submit") return;
      activity.current = Date.now();
    }
    const events = ["pointerdown", "keydown", "input", "wheel", "touchmove", "pointermove"];
    for (const event of events) window.addEventListener(event, touch, { passive: true });
    return () => {
      for (const event of events) window.removeEventListener(event, touch);
    };
  }, [confirm]);
  function receive(b: Band, enter = false) {
    const prev = active.current;
    const song = structuredClone(enter ? initial : current());
    song.bars = b.bars ?? 4;
    song.bpm = b.bpm ?? 120;
    const merge = (s: Song) => {
      s.tracks.forEach((t, i) => {
        if (!enter && b.mine === i && !b.locked) return;
        const p = b.parts.find((p) => p.seat === i);
        t.linked = b.bars === 8 && (p?.linked ?? !p?.notes.length);
        t.notes = p?.notes ?? [];
        if (enter || !prev?.parts.some((x) => x.seat === i)) {
          t.swing = p?.swing;
          t.volume = p?.volume ?? 75;
          t.reverb = p?.reverb;
          t.delay = p?.delay;
        }
        t.preset = p?.preset ?? b.sounds?.[i] ?? 0;
        t.roundRobin = p?.roundRobin;
      });
      return s;
    };
    if (enter) {
      active.current = b;
      reset(merge(song));
      select(Math.max(b.mine, 0));
      last.current = JSON.stringify(partAt(Math.max(0, b.mine)));
      restore(b);
      window.history.replaceState(null, "", songURL(b.room));
      activity.current = 0;
      renew.current = 0;
    } else if (
      JSON.stringify(prev?.parts) !== JSON.stringify(b.parts) ||
      prev?.locked !== b.locked
    ) {
      useStudio.setState((s) => ({
        song: merge(song),
        back: b.locked ? [] : s.back.map((x) => merge(structuredClone(x))),
        forward: b.locked
          ? []
          : s.forward.map((x) => merge(structuredClone(x))),
      }));
    }
    active.current = b;
    updateClock(b);
    setBand(b);
  }

  function exit(path = "/dashboard") {
    active.current = null;
    location.assign(path);
  }
  useEffect(() => {
    setRoom(new URLSearchParams(location.search).get("band") || "");
  }, []);
  useEffect(() => {
    if (!member || !room) return;
    let alive = true;
    busy(true);
    call("read", { room, deferSeen: true })
      .then((next) => {
        if (alive) {
          receive(next, true);
          statusSet("Connected");
        }
      })
      .catch((e) => {
        if (alive) report((e as Error).message);
      })
      .finally(() => {
        if (alive) busy(false);
      });
    return () => {
      alive = false;
    };
  }, [member, room]);
  useEffect(() => {
    if (!band?.reveal || band.finished !== 4) return;
    const room = band.room;
    function acknowledge() {
      if (!document.hidden) void call("read", { room }).catch(() => {});
    }
    acknowledge();
    document.addEventListener("visibilitychange", acknowledge);
    window.addEventListener("online", acknowledge);
    return () => {
      document.removeEventListener("visibilitychange", acknowledge);
      window.removeEventListener("online", acknowledge);
    };
  }, [band?.room, band?.reveal]);
  async function match() {
    busy(true);
    report("");
    try {
      const next = await call(
        "match",
        expired && band ? { excludeRoom: band.room } : {},
      );
      expire(false);
      receive(next, true);
      statusSet("Connected");
    } catch (e) {
      report((e as Error).message);
    } finally {
      busy(false);
    }
  }
  async function sync(
    action = "auto",
    credit?: {
      hint?: string;
      credit?: boolean;
      title?: string;
      alias?: string;
    },
  ) {
    const b = active.current;
    if (!b || inFlight.current) return;
    inFlight.current = true;
    const part = partAt(Math.max(b.mine, 0)),
      snapshot = JSON.stringify(part);
    const dirty = !b.locked && (snapshot !== last.current || !!attempt.current);
    if (action === "auto")
      action = dirty
        ? "save"
        : !b.locked &&
            activity.current > renew.current &&
            (Date.now() - renew.current > 60000 || (b.deadline ?? Infinity) - Date.now() <= 120000)
          ? "renew"
          : "read";
    const goToBands = action === "bands";
    const leaving = action === "exit" || goToBands;
    if (leaving) action = dirty ? "save" : "read";
    if (action === "save") statusSet("Saving…");
    try {
      const read = () =>
        call("read", { room: b.room, lease: b.lease, deferSeen: true });
      // Resolve a lost response before retrying. A different tab's receipt
      // is never permission to replay the current tab's edits over its save.
      let next: Band;
      const uncertain = attempt.current;
      if (uncertain) {
        next = await read();
        if (active.current !== b) return;
        if (
          !next.locked &&
          next.rev === b.rev + 1 &&
          next.receipt === uncertain.nonce
        ) {
          last.current = uncertain.snapshot;
          attempt.current = null;
          receive(next);
          checkpoint(next);
          report("");
          statusSet("Connected");
          if (action !== "save" || leaving) {
            inFlight.current = false;
            await sync(
              leaving ? (goToBands ? "bands" : "exit") : action,
              credit,
            );
          }
          return;
        }
        if (!next.locked && next.rev !== b.rev)
          throw new RevisionConflict(
            "Another tab saved changes. Reopen My bands to load them.",
          );
        attempt.current = null;
        if (next.locked) action = "read";
      }
      if (action === "save") {
        attempt.current = {
          nonce: Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
            n.toString(16).padStart(2, "0"),
          ).join(""),
          snapshot,
        };
        checkpoint(b);
      }
      try {
        next = await call(action, {
          ...credit,
          room: b.room,
          lease: b.lease,
          rev: b.rev,
          deferSeen: true,
          nonce: attempt.current?.nonce,
          part: action === "submit" || action === "save" ? part : undefined,
        });
      } catch (e) {
        if (!(e instanceof RevisionConflict) || b.locked) throw e;
        next = await read();
        if (
          !next.locked &&
          (!attempt.current ||
            next.receipt !== attempt.current.nonce ||
            next.rev !== b.rev + 1)
        )
          throw e;
      }
      if (active.current !== b) return;
      if (action === "leave") {
        checkpoint(b, true);
        exit("/bands");
        return;
      }
      if (!b.locked && next.lease !== b.lease) throw new TurnExpired();
      const advanced =
        !next.locked && next.rev !== b.rev + (action === "save" ? 1 : 0);
      if (
        advanced &&
        (dirty || JSON.stringify(partAt(b.mine)) !== last.current)
      )
        throw new RevisionConflict(
          "Another tab saved changes. Reopen My bands to load them.",
        );
      if (action !== "read") renew.current = Date.now();
      if (action === "save" || action === "submit") last.current = snapshot;
      attempt.current = null;
      if (advanced) checkpoint(b, true);
      receive(next, advanced);
      checkpoint(next);
      // Polls, autosaves and unsuccessful submissions must preserve the form.
      if (!b.locked && next.locked) {
        ask("");
        if (!next.waiting) showSubmitted(next.room);
      }
      if (
        leaving &&
        (next.locked || JSON.stringify(partAt(next.mine)) === last.current)
      ) {
        exit(goToBands ? "/bands" : "/dashboard");
        return;
      }
      report("");
      statusSet(
        !next.locked && JSON.stringify(partAt(next.mine)) !== last.current
          ? "Unsaved edits"
          : "Connected",
      );
    } catch (e) {
      if (active.current !== b) return;
      if (e instanceof TurnExpired && !b.locked) {
        endTurn();
        return;
      }
      report((e as Error).message);
      statusSet(
        e instanceof RevisionConflict ? "Draft conflict" : "Unsaved · retrying",
      );
    } finally {
      inFlight.current = false;
      busy(false);
    }
  }
  useEffect(() => {
    if (!band || band.finished === 4 || expired) return;
    let scheduled: ReturnType<typeof setTimeout>;
    const schedule = () => {
      if (active.current !== band || band.locked) return;
      checkpoint(band);
      clearTimeout(scheduled);
      if (
        attempt.current ||
        JSON.stringify(partAt(band.mine)) !== last.current
      ) {
        statusSet("Unsaved edits");
        scheduled = setTimeout(() => {
          if (!loading) void sync();
        }, 650);
      }
    };
    const unsubscribe = useStudio.subscribe(schedule);
    if (!loading) schedule();
    const guard = (e: BeforeUnloadEvent) => {
      if (
        !band.locked &&
        active.current === band &&
        (attempt.current || JSON.stringify(partAt(band.mine)) !== last.current)
      ) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", guard);
    const timer = setInterval(
      () => {
        if (!document.hidden && !loading) void sync();
      },
      band.locked ? 20000 : 12000,
    );
    return () => {
      clearTimeout(scheduled);
      clearInterval(timer);
      unsubscribe();
      window.removeEventListener("beforeunload", guard);
    };
  }, [band, loading, expired]);
  // Reconcile with the server on wake and at zero, including renewals
  // made in a different tab. Offline is never proof of expiry.
  useEffect(() => {
    if (!band || band.locked || expired || !band.deadline) return;
    const b = band;
    let retryAt = 0;
    async function verify(force = false) {
      if (active.current !== b) return;
      const left = updateClock(b);
      if (document.hidden || inFlight.current || pending.current || loading)
        return;
      // Renew promptly for genuine activity near expiry, never for a poll.
      const urgent = left !== null && left > 0 && left <= 120 && activity.current > renew.current;
      if (!force && ((!urgent && left !== 0) || Date.now() < retryAt)) return;
      retryAt = Date.now() + 12000;
      if (left === 0) check(true);
      try {
        await sync(left !== 0 ? "auto" : "read");
      } finally {
        check(false);
      }
    }
    const wake = () => void verify(true);
    const timer = window.setInterval(() => void verify(), 500);
    void verify();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    window.addEventListener("pageshow", wake);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      window.removeEventListener("pageshow", wake);
    };
  }, [band, expired, loading]);
  async function extend() {
    if (pending.current) return;
    pending.current = true;
    extending(true);
    try {
      while (inFlight.current) await new Promise((r) => setTimeout(r, 60));
      if (active.current && !active.current.locked) await sync("renew");
    } finally {
      pending.current = false;
      extending(false);
    }
  }
  async function control(
    action: string,
    credit?: {
      hint?: string;
      credit?: boolean;
      title?: string;
      alias?: string;
    },
  ) {
    if (pending.current) return;
    pending.current = true;
    busy(true);
    while (inFlight.current) await new Promise((r) => setTimeout(r, 60));
    if (active.current) await sync(action, credit);
    else busy(false);
    pending.current = false;
  }
  return {
    submitted,
    showSubmitted,
    hasUnsynced: () =>
      !!band &&
      !band.locked &&
      JSON.stringify(partAt(band.mine)) !== last.current,
    expired,
    seconds,
    extend,
    renewing,
    checking,
    band,
    room,
    idx,
    select,
    loading,
    error,
    status,
    confirm,
    ask,
    control,
    exit,
    match,
  };
}
