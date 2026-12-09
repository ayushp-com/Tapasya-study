"use client";

import { useEffect } from "react";

/**
 * While the study timer runs, ask the browser not to treat this tab as idle.
 *
 * 1. A Web Lock is held for as long as the timer runs. Chrome does not freeze a page that holds one.
 * 2. A small local log of freeze / resume / discard events (browser storage only, nothing is
 *    sent anywhere), so it is possible to see what the browser actually does to the tab.
 *
 * (An inaudible tone was tried and removed: Brave / Chrome do not count silent audio as playing,
 * so it gave no protection.)
 *
 * Desktop only (mouse / trackpad); on phones it does nothing.
 */

const LOG_KEY = "tapasya-tab-sleep-log";

export function logTabEvent(type: string, detail?: Record<string, unknown>) {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    const list: unknown[] = raw ? JSON.parse(raw) : [];
    list.push({ at: new Date().toISOString(), type, ...detail });
    localStorage.setItem(LOG_KEY, JSON.stringify(list.slice(-30)));
  } catch {
    // storage unavailable: logging is optional
  }
}

export function useKeepTabAwake(active: boolean) {
  useEffect(() => {
    if (!active) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;

    // ---- Layer 1: Web Lock ----
    let releaseLock: (() => void) | null = null;
    const locks = (navigator as Navigator & { locks?: LockManager }).locks;
    if (locks?.request) {
      const name = `tapasya-timer-running-${Math.random().toString(36).slice(2)}`;
      void locks
        .request(name, () => new Promise<void>(resolve => { releaseLock = resolve; }))
        .catch(() => {});
    }

    // ---- Layer 2: what does the browser do to this tab? (Chrome-type browsers only) ----
    if ((document as Document & { wasDiscarded?: boolean }).wasDiscarded) logTabEvent("was-discarded");
    let frozenAt = 0;
    const onFreeze = () => { frozenAt = Date.now(); logTabEvent("freeze"); };
    const onResume = () => {
      logTabEvent("resume", frozenAt ? { frozenSeconds: Math.round((Date.now() - frozenAt) / 1000) } : undefined);
      frozenAt = 0;
    };
    document.addEventListener("freeze", onFreeze);
    document.addEventListener("resume", onResume);

    return () => {
      document.removeEventListener("freeze", onFreeze);
      document.removeEventListener("resume", onResume);
      releaseLock?.();
    };
  }, [active]);
}
