"use client";
import { useState, useRef, useEffect } from "react";
import { call, songURL, type Band } from "../shared/bandClient";
import { useStudio, current, initial, type Song } from "../store";

// This hook owns the server draft and lease. Solo saves never pass through here.
function partAt(i: number) {
  const t = current().tracks[i];
  return { notes: t.notes, preset: t.preset };
}
function reset(song: Song) {
  useStudio.setState({ song, back: [], forward: [] });
}

export function useBandSession(member: string | undefined) {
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
  useEffect(() => {
    function touch() {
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
    song.bars = 4;
    song.bpm = 120;
    const merge = (s: Song) => {
      s.tracks.forEach((t, i) => {
        if (!enter && b.mine === i && !b.locked) return;
        const p = b.parts.find((p) => p.seat === i);
        t.notes = p?.notes ?? [];
        t.preset = p?.preset ?? 0;
      });
      return s;
    };
    if (enter) {
      active.current = b;
      reset(merge(song));
      select(Math.max(b.mine, 0));
      last.current = JSON.stringify(partAt(Math.max(0, b.mine)));
      if (!room) window.history.replaceState(null, "", songURL(b.room));
      activity.current = Date.now();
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
    setBand(b);
  }

  function exit(path = "/solo") {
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
      const next = await call("match");
      receive(next, true);
      statusSet("Connected");
    } catch (e) {
      report((e as Error).message);
    } finally {
      busy(false);
    }
  }
  async function sync(action = "auto") {
    const b = active.current;
    if (!b || inFlight.current) return;
    inFlight.current = true;
    const part = partAt(Math.max(b.mine, 0)),
      snapshot = JSON.stringify(part);
    const dirty = !b.locked && snapshot !== last.current;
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
        room: b.room,
        lease: b.lease,
        rev: b.rev,
        part: action === "submit" || action === "save" ? part : undefined,
      });
      if (active.current !== b) return;
      if (action === "leave" || leaving) {
        exit(goToBands || action === "leave" ? "/dashboard" : "/solo");
        return;
      }
      if (
        !b.locked &&
        (next.lease !== b.lease ||
          (!next.locked && next.rev !== b.rev + (action === "save" ? 1 : 0)))
      )
        throw new Error("Seat changed. Return to solo and reopen the band.");
      if (action !== "read") renew.current = Date.now();
      if (action === "save" || action === "submit") last.current = snapshot;

      receive(next);
      report("");
      statusSet(
        !next.locked && JSON.stringify(partAt(next.mine)) !== last.current
          ? "Unsaved edits"
          : "Connected",
      );
    } catch (e) {
      report((e as Error).message);
      statusSet("Offline");
    } finally {
      inFlight.current = false;
      busy(false);
      ask("");
    }
  }
  useEffect(() => {
    if (!band || band.finished === 4) return;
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
  }, [band, loading]);
  async function control(action: string) {
    busy(true);
    while (inFlight.current) await new Promise((r) => setTimeout(r, 60));
    await sync(action);
  }
  return {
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
