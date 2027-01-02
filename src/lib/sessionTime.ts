// Shared rules for how long a study session counts and whether it is still live.
// A timer sends a heartbeat every 3 minutes. If the last heartbeat is older than
// HEARTBEAT_STALE_MS the session is treated as ended (a "ghost"), and it only
// counts up to the last heartbeat (+ a small grace), never up to "now".

export const HEARTBEAT_STALE_MS = 8 * 60 * 1000; // must match the server (cleanup job + heartbeat function)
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

// ---------- Calendar days in a given IANA time zone ----------
// An empty / invalid zone falls back to the browser's own zone.

function safeZone(tz?: string | null): string | undefined {
  if (!tz) return undefined;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return undefined;
  }
}

// Offset of `tz` from UTC at the instant `ms`, in milliseconds
function zoneOffsetMs(ms: number, tz?: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23",
    year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
  }).formatToParts(new Date(ms));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(ms / 1000) * 1000;
}

// Midnight (start of the calendar day) in `tz` for the day that contains `ms`
export function zonedDayStart(ms: number, tz?: string | null): number {
  const zone = safeZone(tz);
  const offset = zoneOffsetMs(ms, zone);
  const local = new Date(ms + offset); // wall-clock time of that zone, read as UTC
  const wallMidnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  let start = wallMidnight - zoneOffsetMs(wallMidnight - offset, zone);
  // daylight-saving change between midnight and `ms`: settle once more
  const check = wallMidnight - zoneOffsetMs(start, zone);
  if (check !== start) start = check;
  return start;
}

export type DayBounds = { start: number; end: number; prevStart: number };

// Today's [start, end) and yesterday's start for someone living in `tz`
export function zonedDayBounds(ms: number, tz?: string | null): DayBounds {
  const start = zonedDayStart(ms, tz);
  return {
    start,
    end: zonedDayStart(start + 30 * 60 * 60 * 1000, tz),
    prevStart: zonedDayStart(start - 60 * 60 * 1000, tz),
  };
}

// "10:40 PM" in that zone, or "" when the zone is unknown
export function timeInZone(ms: number, tz?: string | null): string {
  const zone = safeZone(tz);
  if (!zone) return "";
  return new Intl.DateTimeFormat([], { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(new Date(ms));
}

export function browserZone(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; }
}