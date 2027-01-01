"use client";

import { useState, type CSSProperties } from "react";
import { Clock3, Crown, Flame, Search, Users } from "lucide-react";
import "./world.css";
import { browserZone, isSessionLive, sessionEndMs, timeInZone, zonedDayBounds } from "@/lib/sessionTime";

export type WorldSession = {
  id: string;
  user_id: string;
  username: string;
  subject_name: string;
  started_at: string;
  ended_at: string | null;
  last_heartbeat_at?: string | null;
};

type Props = {
  sessions: WorldSession[];
  loading: boolean;
  error: string;
  now: number;
  myUsername: string;
  /** user_id -> IANA time zone from their profile (missing = unknown) */
  timezones?: Record<string, string>;
  /** the viewer's own saved time zone */
  myTimezone?: string;
};

type Student = {
  id: string;
  username: string;
  seconds: number;
  live: boolean;
  latest: number;
  subject: string;
  tz: string;
};

const clock = (total: number) =>
  `${Math.floor(total / 3600)}:${String(Math.floor((total % 3600) / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

// "7m 40s" or "1h 05m", easier to read than 0:07:40 in a sentence
const human = (total: number) => {
  const t = Math.max(0, Math.round(total));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  if (h) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m) return `${m}m ${String(t % 60).padStart(2, "0")}s`;
  return `${t}s`;
};

// Live = open row with a fresh heartbeat (ghost sessions are not live)
const isLive = isSessionLive;

type Range = { from: number; to: number };

// One row per student, counting only the time that falls inside THEIR [from, to):
// every student's "today" starts at midnight in their own time zone.
function rank(sessions: WorldSession[], rangeFor: (userId: string) => Range, now: number, timezones: Record<string, string>): Student[] {
  const students = new Map<string, Student>();

  for (const session of sessions) {
    const { from, to } = rangeFor(session.user_id);
    const live = isLive(session, now);

    const started = new Date(session.started_at).getTime();
    const ended = Math.min(sessionEndMs(session, now), now);
    const overlap = Math.min(ended, to) - Math.max(started, from);
    const startsInside = started >= from && started < to;
    if (overlap <= 0 && !startsInside) continue;

    const student = students.get(session.user_id) ?? {
      id: session.user_id, username: "student", seconds: 0, live: false, latest: 0, subject: "Study session",
      tz: timezones[session.user_id] ?? "",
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

  return [...students.values()].sort((a, b) => b.seconds - a.seconds);
}

// Every student gets their own stable colour, so avatars are easy to tell apart
const hueOf = (name: string) => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) % 360;
  return hash;
};

const Avatar = ({ student }: { student: Student }) => (
  <span
    className={`wp-avatar ${student.live ? "is-live" : ""}`}
    style={{ "--hue": hueOf(student.username) } as CSSProperties}
    aria-hidden="true"
  >
    {student.username.charAt(0).toUpperCase()}
  </span>
);

export default function WorldView({ sessions, loading, error, now, myUsername, timezones = {}, myTimezone = "" }: Props) {
  const [period, setPeriod] = useState<"today" | "yesterday">("today");
  const [search, setSearch] = useState("");

  // The clock is set after the page mounts
  if (!now) return null;

  // The viewer's own zone is the fallback for students who have not saved one
  const viewerZone = myTimezone || browserZone();
  const boundsCache = new Map<string, ReturnType<typeof zonedDayBounds>>();
  const boundsFor = (userId: string) => {
    const zone = timezones[userId] || viewerZone;
    let bounds = boundsCache.get(zone);
    if (!bounds) { bounds = zonedDayBounds(now, zone); boundsCache.set(zone, bounds); }
    return bounds;
  };

  const today = rank(sessions, id => ({ from: boundsFor(id).start, to: now + 1 }), now, timezones);
  const yesterday = rank(sessions, id => ({ from: boundsFor(id).prevStart, to: boundsFor(id).start }), now, timezones);
  // "10:40 PM there" for students living in a different zone than the viewer
  const localTime = (student: Student) =>
    student.tz && student.tz !== viewerZone ? timeInZone(now, student.tz) : "";
  const students = period === "today" ? today : yesterday;

  const liveNow = today.filter(s => s.live);
  const totalToday = today.reduce((sum, s) => sum + s.seconds, 0);
  const best = students[0]?.seconds || 1;
  const myIndex = students.findIndex(s => s.username === myUsername);
  const me = students[myIndex];
  const query = search.trim().toLowerCase().replace(/^@/, "");
  const visible = students
    .map((student, index) => ({ student, place: index + 1 }))
    .filter(row => row.student.username.toLowerCase().includes(query));
  const podium = students.filter(s => s.seconds > 0).slice(0, 3);

  return (
    <div className="wp">
      <div className="wp-card wp-hero">
        <div>
          <p className="wp-live-tag"><i /> Live</p>
          <h1>{liveNow.length ? `${liveNow.length} ${liveNow.length === 1 ? "student is" : "students are"} studying right now` : "The world is waiting for you"}</h1>
          <p className="wp-sub">{liveNow.length ? "Start your timer and join them." : "Start your timer and be the first one live."}</p>
        </div>
        {liveNow.length > 0 && (
          <div className="wp-stack" aria-label="Studying now">
            {liveNow.slice(0, 6).map(s => <span key={s.id} title={`@${s.username} · ${s.subject}`}><Avatar student={s} /></span>)}
            {liveNow.length > 6 && <b>+{liveNow.length - 6}</b>}
          </div>
        )}
      </div>

      <div className="wp-stats">
        <div className="wp-card wp-stat"><span className="wp-stat-icon"><Flame size={17} /></span><p>Studying now</p><strong>{liveNow.length}</strong></div>
        <div className="wp-card wp-stat"><span className="wp-stat-icon"><Clock3 size={17} /></span><p>Study time today</p><strong>{clock(totalToday)}</strong></div>
        <div className="wp-card wp-stat"><span className="wp-stat-icon"><Users size={17} /></span><p>Students today</p><strong>{today.length}</strong></div>
      </div>

      {error ? (
        <div className="wp-card wp-blank" role="alert">{error}</div>
      ) : loading && !sessions.length ? (
        <div className="wp-card wp-blank">Loading worldwide activity…</div>
      ) : (
        <>
          <div className="wp-controls">
            <div className="wp-segment">
              {([["today", "Today", today.length], ["yesterday", "Yesterday", yesterday.length]] as const).map(([id, label, count]) => (
                <button key={id} type="button" className={period === id ? "is-active" : ""} aria-pressed={period === id} onClick={() => setPeriod(id)}>
                  {label} <span>{count}</span>
                </button>
              ))}
            </div>
            <label className="wp-search">
              <Search size={14} />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Find a student..." aria-label="Find a student" />
            </label>
          </div>

          {podium.length > 0 && !query && (
            <div className="wp-podium">
              {podium.map((s, i) => (
                <div key={s.id} className={`wp-card wp-winner is-${i + 1}`}>
                  <span className="wp-medal">{i === 0 ? <Crown size={15} /> : i + 1}</span>
                  <Avatar student={s} />
                  <p className="wp-name">@{s.username}</p>
                  <p className="wp-subject">{s.subject}</p>
                  <strong>{clock(s.seconds)}</strong>
                </div>
              ))}
            </div>
          )}

          {me && !query && (
            <div className={`wp-card wp-mine ${myIndex === 0 ? "is-leader" : ""}`}>
              <div className="wp-mine-rank">
                <b>#{myIndex + 1}</b>
                <span>of {students.length}</span>
              </div>
              <div className="wp-mine-body">
                {myIndex > 0 ? (
                  <>
                    <p className="wp-mine-title">
                      <strong>{human(students[myIndex - 1].seconds - me.seconds)}</strong> more to pass @{students[myIndex - 1].username}
                    </p>
                    <div className="wp-mine-meter" aria-hidden="true">
                      <i style={{ width: `${Math.min(100, (me.seconds / Math.max(1, students[myIndex - 1].seconds)) * 100)}%` }} />
                    </div>
                    <div className="wp-mine-scale">
                      <span>You · {clock(me.seconds)}</span>
                      <span>@{students[myIndex - 1].username} · {clock(students[myIndex - 1].seconds)}</span>
                    </div>
                  </>
                ) : students.length > 1 ? (
                  <p className="wp-mine-title">
                    You&apos;re leading {period === "today" ? "today" : "yesterday"}, <strong>{human(me.seconds - students[1].seconds)}</strong> ahead of @{students[1].username}
                  </p>
                ) : (
                  <p className="wp-mine-title">You&apos;re the only one on the board {period === "today" ? "today" : "yesterday"}</p>
                )}
              </div>
            </div>
          )}

          <div className="wp-card wp-board">
            <div className="wp-board-head">
              <h2>Leaderboard</h2>
              <span>{students.length} {students.length === 1 ? "student" : "students"}</span>
            </div>
            {visible.map(({ student, place }) => (
              <div
                key={student.id}
                className={`wp-row ${student.username === myUsername ? "is-me" : ""}`}
                style={{ "--i": Math.min(place, 12) } as CSSProperties}
              >
                <span className={`wp-place ${place <= 3 && student.seconds > 0 ? `is-top is-top-${place}` : ""}`}>{place}</span>
                <Avatar student={student} />
                <div className="wp-info">
                  <p className="wp-name">@{student.username}{student.username === myUsername ? " · You" : ""}</p>
                  <p className="wp-subject">{student.subject}{localTime(student) ? ` · ${localTime(student)} there` : ""}</p>
                  <div className="wp-meter"><span style={{ width: `${(student.seconds / best) * 100}%` }} /></div>
                </div>
                <div className="wp-end">
                  <strong>{clock(student.seconds)}</strong>
                  <span className={student.live ? "wp-status is-live" : "wp-status"}>{student.live ? "Studying" : "Studied"}</span>
                </div>
              </div>
            ))}
            {!visible.length && (
              <p className="wp-blank">
                {query ? "No student found." : period === "today" ? "No study sessions yet today." : "No study sessions were recorded yesterday."}
              </p>
            )}
          </div>
        </>
      )}

      <p className="wp-note">Your username, subject and study time are visible to others on this page.</p>
    </div>
  );
}