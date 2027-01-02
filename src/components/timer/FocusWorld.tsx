"use client";

import { useMemo } from "react";
import { browserZone, isSessionLive, sessionEndMs, zonedDayBounds } from "@/lib/sessionTime";

export type FocusWorldSession = {
  id: string;
  user_id: string;
  username: string;
  subject_name: string;
  started_at: string;
  ended_at: string | null;
  last_heartbeat_at?: string | null;
};

type Props = {
  sessions: FocusWorldSession[];
  loading: boolean;
  error: string;
  now: number;
  myUsername: string;
  /** user_id -> IANA time zone from their profile */
  timezones?: Record<string, string>;
  myTimezone?: string;
};

type Student = { id: string; username: string; seconds: number; live: boolean; latest: number; subject: string };

const SHOW_MAX = 60;

const clock = (total: number) =>
  `${String(Math.floor(total / 3600)).padStart(2, "0")}:${String(Math.floor((total % 3600) / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

// Same rules as the World page: one row per student, counting only the time inside THEIR "today"
// (midnight in their own time zone), and "live" means a running timer with a fresh heartbeat.
function rankToday(
  sessions: FocusWorldSession[],
  now: number,
  fromFor: (userId: string) => number,
): Student[] {
  const students = new Map<string, Student>();

  for (const session of sessions) {
    const from = fromFor(session.user_id);
    const to = now + 1;
    const live = isSessionLive(session, now);

    const started = new Date(session.started_at).getTime();
    const ended = Math.min(sessionEndMs(session, now), now);
    const overlap = Math.min(ended, to) - Math.max(started, from);
    const startsInside = started >= from && started < to;
    if (overlap <= 0 && !startsInside) continue;

    const student = students.get(session.user_id) ?? {
      id: session.user_id, username: "student", seconds: 0, live: false, latest: 0, subject: "Study session",
    };
    student.seconds += Math.max(0, Math.floor(overlap / 1000));
    student.live ||= live && to > now;
    if (started >= student.latest) {
      student.latest = started;
      student.username = session.username || student.username;
      student.subject = session.subject_name || "Study session";
    }
    students.set(session.user_id, student);
  }

  return [...students.values()];
}

function Lamp({ active }: { active: boolean }) {
  const color = active ? "#FF7628" : "#55585D";
  return (
    <svg viewBox="0 0 64 64" className="h-[54px] w-[54px]" fill="none" aria-hidden="true">
      {active && <path d="M17 18H47L59 58H5L17 18Z" fill="#FF7628" opacity=".10" />}
      <path d="M23 8H41L46 25H18L23 8Z" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M32 25V48M14 48H50M14 48V56M50 48V56M10 56H54" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
      {active && <path d="M25 13H39" stroke="#FFB17D" strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
}

/** "Everyone on Tapasya" for focus mode: everyone studying now and everyone who studied today (World data, no extra requests). */
export default function FocusWorld({ sessions, loading, error, now, myUsername, timezones = {}, myTimezone = "" }: Props) {
  const students = useMemo(() => {
    if (!now) return [];
    const viewerZone = myTimezone || browserZone();
    const cache = new Map<string, number>();
    const fromFor = (userId: string) => {
      const zone = timezones[userId] || viewerZone;
      let start = cache.get(zone);
      if (start === undefined) { start = zonedDayBounds(now, zone).start; cache.set(zone, start); }
      return start;
    };
    return rankToday(sessions, now, fromFor)
      .sort((a, b) => Number(b.live) - Number(a.live) || b.seconds - a.seconds || a.username.localeCompare(b.username));
  }, [sessions, now, timezones, myTimezone]);

  if (!now) return null;

  const liveCount = students.filter(s => s.live).length;
  const shown = students.slice(0, SHOW_MAX);
  const hidden = students.length - shown.length;

  return (
    <div className="tm-world">
      <div className="tm-world-head">
        <div>
          <h2>
            Everyone on Tapasya
            <span className="tm-world-live"><i /> LIVE</span>
          </h2>
          <p>{liveCount} studying now · {students.length} studied today</p>
        </div>
      </div>

      {error ? (
        <p className="tm-world-note" role="alert">{error}</p>
      ) : loading && !sessions.length ? (
        <p className="tm-world-note">Loading…</p>
      ) : !shown.length ? (
        <p className="tm-world-note">No one has studied yet today. Be the first!</p>
      ) : (
        <div className="tm-world-grid">
          {shown.map(student => {
            const mine = student.username === myUsername;
            return (
              <div key={student.id} className={`tm-world-tile ${student.live ? "is-live" : ""} ${mine ? "is-me" : ""}`}>
                <Lamp active={student.live} />
                <p className="tm-world-name">@{student.username}{mine ? " · You" : ""}</p>
                <p className="tm-world-time">{clock(student.seconds)}</p>
                <p className="tm-world-sub">{student.live ? student.subject : "Studied"}</p>
              </div>
            );
          })}
        </div>
      )}
      {hidden > 0 && <p className="tm-world-more">+{hidden} more students</p>}
    </div>
  );
}