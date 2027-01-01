"use client";
import { useState, useRef, useEffect } from "react";
import { call, songURL, TurnExpired, type Band } from "../shared/bandClient";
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
  const activity = useRef(0);
  const [expired, expire] = useState(false);
  const [seconds, tick] = useState<number | null>(null);
  const [checking, check] = useState(false);
  const [renewing, extending] = useState(false);
  const pending = useRef(false);
  const endTurn = () => {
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
  useEffect(() => {
    function touch() {
      // Interacting with the confirmation dialog must not renew a turn.
      const b = active.current;
      if (
        !b?.deadline ||
        b.locked ||
        document.hidden ||
        b.deadline - Date.now() <= 120000
      )
        return;
      activity.current = Date.now();
    }
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    return () => {
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
    };
  }, []);
  const [confirm, ask] = useState("");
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
    call("read", { room })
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
      hint?: number;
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
    const dirty = !b.locked && snapshot !== last.current;
    if (
      action === "auto" &&
      b.deadline &&
      b.deadline - Date.now() <= 120000 &&
      !dirty
    )
      action = "read";
    if (action === "auto")
      action = dirty
        ? "save"
        : !b.locked &&
            activity.current > renew.current &&
            Date.now() - renew.current > 60000
          ? "renew"
          : "read";
    const goToBands = action === "bands";
    const leaving = action === "exit" || goToBands;
    if (leaving) action = dirty ? "save" : "read";
    if (action === "save") statusSet("Saving…");
    try {
      const next = await call(action, {
        ...credit,
        room: b.room,
        lease: b.lease,
        rev: b.rev,
        part: action === "submit" || action === "save" ? part : undefined,
      });
      if (active.current !== b) return;
      if (action === "leave" || leaving) {
        exit(goToBands || action === "leave" ? "/bands" : "/dashboard");
        return;
      }
      if (
        !b.locked &&
        (next.lease !== b.lease ||
          (!next.locked && next.rev !== b.rev + (action === "save" ? 1 : 0)))
      )
        throw new Error("Seat changed. Return home and reopen the band.");
      if (action !== "read") renew.current = Date.now();
      if (action === "save" || action === "submit") last.current = snapshot;

      receive(next);
      if (action === "submit" && next.locked) showSubmitted(next.room);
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
      statusSet("Offline");
    } finally {
      inFlight.current = false;
      busy(false);
      ask("");
    }
  }
  useEffect(() => {
    if (!band || band.finished === 4 || expired) return;
    let scheduled: ReturnType<typeof setTimeout>;
    const unsubscribe = useStudio.subscribe(() => {
      if (
        !band.locked &&
        active.current?.room === band.room &&
        JSON.stringify(partAt(band.mine)) !== last.current
      ) {
        statusSet("Unsaved edits");
        clearTimeout(scheduled);
        scheduled = setTimeout(() => {
          if (!loading) void sync();
        }, 650);
      }
    });
    const guard = (e: BeforeUnloadEvent) => {
      if (
        !band.locked &&
        active.current?.room === band.room &&
        JSON.stringify(partAt(band.mine)) !== last.current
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
      if (!force && (left !== 0 || Date.now() < retryAt)) return;
      retryAt = Date.now() + 12000;
      if (left === 0) check(true);
      try {
        await sync("read");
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
      hint?: number;
      credit?: boolean;
      title?: string;
      alias?: string;
    },
  ) {
    busy(true);
    while (inFlight.current) await new Promise((r) => setTimeout(r, 60));
    if (active.current) await sync(action, credit);
    else busy(false);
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
