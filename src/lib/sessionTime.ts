// Shared rules for how long a study session counts and whether it is still live.
// A timer sends a heartbeat every 30 s. If the last heartbeat is older than
// HEARTBEAT_STALE_MS the session is treated as ended (a "ghost"), and it only
// counts up to the last heartbeat (+ a small grace), never up to "now".

export const HEARTBEAT_STALE_MS = 5 * 60 * 1000;
export const HEARTBEAT_GRACE_MS = 30 * 1000;
// Old rows without any heartbeat (legacy) are trusted for at most a day.
export const LEGACY_STALE_MS = 24 * 60 * 60 * 1000;

export type TimedSession = {
  started_at: string;
  ended_at: string | null;
  last_heartbeat_at?: string | null;
};

export function isSessionLive(s: TimedSession, now: number): boolean {
  if (s.ended_at !== null) return false;
  if (s.last_heartbeat_at) return now - new Date(s.last_heartbeat_at).getTime() < HEARTBEAT_STALE_MS;
  return now - new Date(s.started_at).getTime() < LEGACY_STALE_MS;
}

// Millisecond timestamp at which this session stopped counting.
export function sessionEndMs(s: TimedSession, now: number): number {
  if (s.ended_at !== null) return new Date(s.ended_at).getTime();
  if (isSessionLive(s, now)) return now;
  if (s.last_heartbeat_at) {
    const started = new Date(s.started_at).getTime();
    return Math.max(started, new Date(s.last_heartbeat_at).getTime() + HEARTBEAT_GRACE_MS);
  }
  return new Date(s.started_at).getTime();
}

// Milliseconds of the session that fall inside [from, to).
export function overlapMs(s: TimedSession, from: number, to: number, now: number): number {
  const started = new Date(s.started_at).getTime();
  const ended = Math.min(sessionEndMs(s, now), now);
  return Math.max(0, Math.min(ended, to) - Math.max(started, from));
}
