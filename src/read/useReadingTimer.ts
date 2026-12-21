import { useCallback, useEffect, useRef, useState } from "react";

export type TimerPhase = "idle" | "running" | "paused" | "done";

export interface ReadingTimer {
  phase: TimerPhase;
  start: () => void;
  pause: () => void;
  resume: () => void;
  /** Milliseconds actually spent reading, pauses already deducted. */
  stop: () => number;
}

/**
 * Times a child reading, and refuses to count the time they were not.
 *
 * Reading speed is the one number here that a bug can silently falsify: nothing
 * looks wrong about 12 wpm, it just quietly tells a parent their child is
 * struggling. So the clock stops the moment the tab goes away — the tablet
 * taken back, a notification opened, the screen locking — exactly as the math
 * app's question timer does, and for the same reason.
 *
 * Elapsed time is derived from timestamps rather than accumulated by an
 * interval: a throttled background tab fires timers late and irregularly, and
 * summing those drifts.
 */
export function useReadingTimer(): ReadingTimer {
  const [phase, setPhase] = useState<TimerPhase>("idle");

  // Accumulated across pauses, plus when the current run began.
  const bankedRef = useRef(0);
  const startedAtRef = useRef<number | null>(null);

  const readElapsed = useCallback(() => {
    const running = startedAtRef.current === null ? 0 : Date.now() - startedAtRef.current;
    return bankedRef.current + running;
  }, []);

  const start = useCallback(() => {
    bankedRef.current = 0;
    startedAtRef.current = Date.now();
    setPhase("running");
  }, []);

  const pause = useCallback(() => {
    setPhase((current) => {
      if (current !== "running") return current;
      bankedRef.current = readElapsed();
      startedAtRef.current = null;
      return "paused";
    });
  }, [readElapsed]);

  const resume = useCallback(() => {
    setPhase((current) => {
      if (current !== "paused") return current;
      startedAtRef.current = Date.now();
      return "running";
    });
  }, []);

  const stop = useCallback(() => {
    const total = readElapsed();
    bankedRef.current = total;
    startedAtRef.current = null;
    setPhase("done");
    return total;
  }, [readElapsed]);

  // The automatic half of the promise above.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") pause();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [pause]);

  return { phase, start, pause, resume, stop };
}
