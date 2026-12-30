"use client";

import { useEffect, useRef } from "react";

type Options = {
  /** stop polling after this many ms without a mouse, key, scroll or touch (default 3 min) */
  idleMs?: number;
  /** turn polling off completely, for example until the user id is known */
  enabled?: boolean;
  /** run the callback once as soon as polling starts (default true) */
  immediate?: boolean;
  /** coming back to the tab or window refreshes only if the last run is older than this (default 10 s) */
  minGapMs?: number;
};

/**
 * Calls `callback` every `intervalMs`, but only while
 *   1. the tab is visible, and
 *   2. the person touched the page in the last `idleMs`.
 * When the tab becomes visible again, or the person starts moving after being idle,
 * it refreshes right away (if the last run was long enough ago).
 *
 * It sends no request by itself. It only decides when your own loader runs.
 * Do not use it for the study timer or its heartbeat.
 */
export function usePolling(
  callback: () => void | Promise<unknown>,
  intervalMs: number,
  { idleMs = 180_000, enabled = true, immediate = true, minGapMs = 10_000 }: Options = {},
) {
  const latest = useRef(callback);
  useEffect(() => {
    latest.current = callback;
  });

  useEffect(() => {
    if (!enabled) return;

    let lastRun = 0;
    let lastActive = Date.now();
    let skipped = false; // a tick was skipped because the tab was hidden or the person was idle

    const visible = () => document.visibilityState === "visible";
    const run = () => {
      lastRun = Date.now();
      skipped = false;
      void latest.current();
    };

    if (immediate) run();
    else lastRun = Date.now();

    const timer = window.setInterval(() => {
      if (!visible() || Date.now() - lastActive > idleMs) {
        skipped = true;
        return;
      }
      run();
    }, intervalMs);

    // Coming back to the tab or window
    const wake = () => {
      if (!visible()) return;
      lastActive = Date.now();
      if (Date.now() - lastRun >= minGapMs) run();
    };

    // Any sign of life. This only stores a number, so it is cheap to call often.
    const touch = () => {
      const now = Date.now();
      lastActive = now;
      if (skipped && visible() && now - lastRun >= minGapMs) run();
    };

    const events = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"] as const;
    for (const name of events) window.addEventListener(name, touch, { passive: true, capture: true });
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", wake);

    return () => {
      window.clearInterval(timer);
      for (const name of events) window.removeEventListener(name, touch, { capture: true });
      window.removeEventListener("focus", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [intervalMs, idleMs, enabled, immediate, minGapMs]);
}