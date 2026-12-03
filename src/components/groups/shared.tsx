"use client";

import type { CSSProperties } from "react";

export type Group = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  goal_hours: number | null;
  max_members: number | null;
  is_public: boolean;
  invite_code: string | null;
  created_by: string;
  created_at: string;
  pinned_message_id?: string | null;
};

export type Member = {
  user_id: string;
  role: string | null;
  username: string;
};

export type StudySession = {
  id: string;
  user_id: string;
  started_at: string;
  ended_at: string | null;
};

export type GroupMessage = {
  id: string;
  group_id: string;
  user_id: string;
  content: string;
  created_at: string;
  username: string;
};

export const CATEGORIES = [
  "All", "General", "JEE", "NEET", "UPSC",
  "Coding", "College", "Other"
];

const CATEGORY_COLORS: Record<string, string> = {
  General: "#ff7628", JEE: "#3b82f6", NEET: "#22c55e", UPSC: "#eab308",
  Coding: "#8b5cf6", College: "#ec4899", Other: "#14b8a6",
};

// Passes the category colour to CSS as --c
export const tint = (category: string | null) =>
  ({ "--c": CATEGORY_COLORS[category ?? "General"] ?? "#ff7628" }) as CSSProperties;

// Local YYYY-MM-DD (toISOString would give the wrong day before 5:30 AM in India)
export const localDay = (date: Date) => date.toLocaleDateString("en-CA");

export const dayStart = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
};

export const shiftDay = (key: string, days: number) => {
  const date = new Date(dayStart(key));
  date.setDate(date.getDate() + days);
  return localDay(date);
};

// A timer left open longer than this was almost certainly never stopped
const STALE_MS = 24 * 60 * 60 * 1000;

export const isLive = (session: StudySession, now: number) =>
  session.ended_at === null && now - new Date(session.started_at).getTime() < STALE_MS;

// Seconds of a session that fall inside [from, to). A running session ends "now".
export const secondsBetween = (session: StudySession, from: number, to: number, now: number) => {
  if (session.ended_at === null && !isLive(session, now)) return 0;
  const start = Math.max(from, new Date(session.started_at).getTime());
  const end = Math.min(to, session.ended_at ? new Date(session.ended_at).getTime() : now);
  return Math.max(0, Math.floor((end - start) / 1000));
};

export const formatStudyTime = (seconds: number) => {
  const safe = Math.max(0, seconds);
  return [Math.floor(safe / 3600), Math.floor((safe % 3600) / 60), safe % 60]
    .map(part => String(part).padStart(2, "0"))
    .join(":");
};

export function Avatar({ name }: { name: string }) {
  return <span className="gp-avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>;
}

export function StudyLamp({ active, seconds }: { active: boolean; seconds: number }) {
  const color = !active
    ? "#8a8a8a"
    : seconds < 7200
      ? "#2fc75a"
      : seconds < 14400
        ? "#f5b800"
        : "#ff5548";

  return (
    <div className="gp-lamp">
      {active && <div className="gp-lamp-glow" style={{ backgroundColor: color }} />}
      <svg viewBox="0 0 88 88" fill="none" aria-hidden="true">
        {active && <path d="M27 25 L61 25 L76 76 L12 76 Z" fill={color} fillOpacity="0.18" />}
        <path d="M31 13 H57 L63 32 H25 L31 13Z" fill={active ? color : "transparent"} stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M44 32 L44 61 L26 61 L26 72" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M26 72 H66" stroke={color} strokeWidth="3" strokeLinecap="round" />
        {active && <path d="M35 20 H53" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.8" />}
      </svg>
    </div>
  );
}