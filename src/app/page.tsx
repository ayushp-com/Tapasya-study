"use client";

// import SnowFall from "@/components/snow/SnowFall";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Timer, CheckSquare, CalendarDays, Users, Plus, Play, Pause,
  MoreVertical, Pencil, Trash2, ChevronUp, ChevronDown, X,
  PanelRight, Check, ChevronLeft, ChevronRight,
  UserRound, LogOut, Globe2, Share2, Download, Sun, Moon, Image as ImageIcon,
  BarChart3, Activity, BookOpen, Coffee, Clock3, RefreshCw, MessageSquare, Menu
} from "lucide-react";
import GroupsPanel from "@/components/groups/GroupsPanel";
import LiveStudyRoom from "@/components/LiveStudyRoom";
import FocusTodos from "@/components/timer/FocusTodos";
import FocusWorld from "@/components/timer/FocusWorld";
import CommunityPanel from "@/components/community/CommunityPanel";
import { createClient } from "@/lib/supabase/client";
import TodoPlanner from "@/components/planner/TodoPlanner";
import CalendarView from "@/components/planner/CalendarView";
import { useSyncedTasks } from "@/lib/useSyncedTasks";
import { useTapasyaExtension } from "@/lib/useTapasyaExtension";
import { useKeepTabAwake } from "@/lib/useKeepTabAwake";
import ExtensionActivity from "@/components/analysis/ExtensionActivity";
import WorldView from "@/components/world/WorldView";
import TimerView from "@/components/timer/TimerView";
import { HEARTBEAT_STALE_MS, overlapMs, zonedDayBounds } from "@/lib/sessionTime";

type Subject = {
  id: number;
  name: string;
  color: string;
  seconds: number;
  targetHours: number;
};

type Task = {
  id: number;
  title: string;
  subject: string;
  deadline: string;
  completed: boolean;
};

type WorldStudySession = {
  id: string;
  user_id: string;
  username: string;
  subject_name: string;
  started_at: string;
  ended_at: string | null;
  last_heartbeat_at?: string | null;
};

const supabase = createClient();

const COLORS = [
  "#FF7628", "#2196F3", "#F5E82E", "#22C55E",
  "#A78BFA", "#EC4899", "#14B8A6", "#F87171"
];

const INITIAL_SUBJECTS: Subject[] = [
  { id: 1, name: "PHYSICS", color: "#2196F3", seconds: 0, targetHours: 1 },
  { id: 2, name: "CHEMISTRY", color: "#22C55E", seconds: 0, targetHours: 1 },
  { id: 3, name: "MATHS", color: "#FF7628", seconds: 0, targetHours: 2 },
];

const EXAM_DEFAULT_SUBJECTS: Record<string, { name: string; color: string; targetHours: number }[]> = {
  "JEE": [
    { name: "PHYSICS", color: "#2196F3", targetHours: 1 },
    { name: "CHEMISTRY", color: "#22C55E", targetHours: 1 },
    { name: "MATHEMATICS", color: "#FF7628", targetHours: 2 },
  ],
  "NEET": [
    { name: "PHYSICS", color: "#2196F3", targetHours: 1 },
    { name: "CHEMISTRY", color: "#22C55E", targetHours: 1 },
    { name: "BIOLOGY", color: "#A78BFA", targetHours: 2 },
  ],
  "UPSC": [
    { name: "POLITY", color: "#2196F3", targetHours: 1 },
    { name: "HISTORY", color: "#F59E0B", targetHours: 1 },
    { name: "GEOGRAPHY", color: "#22C55E", targetHours: 1 },
    { name: "ECONOMY", color: "#A78BFA", targetHours: 1 },
    { name: "ENVIRONMENT", color: "#14B8A6", targetHours: 1 },
    { name: "CURRENT AFFAIRS", color: "#EC4899", targetHours: 1 },
  ],
  "GATE": [
    { name: "ENGINEERING MATHEMATICS", color: "#2196F3", targetHours: 1 },
    { name: "GENERAL APTITUDE", color: "#22C55E", targetHours: 1 },
    { name: "CORE SUBJECT", color: "#FF7628", targetHours: 2 },
  ],
  "CAT": [
    { name: "QUANTITATIVE APTITUDE", color: "#2196F3", targetHours: 1 },
    { name: "VARC", color: "#22C55E", targetHours: 1 },
    { name: "DILR", color: "#FF7628", targetHours: 1 },
  ],
  "CUET": [
    { name: "LANGUAGE", color: "#2196F3", targetHours: 1 },
    { name: "DOMAIN SUBJECTS", color: "#22C55E", targetHours: 2 },
    { name: "GENERAL TEST", color: "#FF7628", targetHours: 1 },
  ],
  "SSC": [
    { name: "QUANTITATIVE APTITUDE", color: "#2196F3", targetHours: 1 },
    { name: "REASONING", color: "#22C55E", targetHours: 1 },
    { name: "ENGLISH", color: "#FF7628", targetHours: 1 },
    { name: "GENERAL AWARENESS", color: "#A78BFA", targetHours: 1 },
  ],
  "Banking": [
    { name: "QUANTITATIVE APTITUDE", color: "#2196F3", targetHours: 1 },
    { name: "REASONING", color: "#22C55E", targetHours: 1 },
    { name: "ENGLISH", color: "#FF7628", targetHours: 1 },
    { name: "BANKING AWARENESS", color: "#A78BFA", targetHours: 1 },
  ],
  "College / University": [
    { name: "SUBJECT 1", color: "#2196F3", targetHours: 1 },
    { name: "SUBJECT 2", color: "#22C55E", targetHours: 1 },
    { name: "SUBJECT 3", color: "#FF7628", targetHours: 1 },
  ],
  "Other": [
    { name: "SUBJECT 1", color: "#2196F3", targetHours: 1 },
    { name: "SUBJECT 2", color: "#22C55E", targetHours: 1 },
    { name: "SUBJECT 3", color: "#FF7628", targetHours: 1 },
  ],
};

function createDefaultSubjects(exam: string): Subject[] {
  return (EXAM_DEFAULT_SUBJECTS[exam] ?? EXAM_DEFAULT_SUBJECTS.Other).map((subject, index) => ({
    id: index + 1,
    ...subject,
    seconds: 0,
  }));
}

// Start (midnight, in the user's timezone) of the first day of an Analysis range
const analyticsRangeDays = (range: "today" | "7d" | "30d") => (range === "today" ? 1 : range === "7d" ? 7 : 30);
function analyticsDays(nowMs: number, range: "today" | "7d" | "30d", tz: string) {
  const days: Array<{ start: number; end: number }> = [];
  let cursor = zonedDayBounds(nowMs, tz);
  for (let i = 0; i < analyticsRangeDays(range); i++) {
    days.unshift({ start: cursor.start, end: cursor.end });
    cursor = zonedDayBounds(cursor.start - 1, tz);
  }
  return days;
}
const analyticsRangeStart = (nowMs: number, range: "today" | "7d" | "30d", tz: string) =>
  analyticsDays(nowMs, range, tz)[0].start;

const dateKey = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const parseDate = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const formatTime = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

function getWeek(date: Date) {
  const monday = new Date(date);
  const day = monday.getDay();
  monday.setDate(monday.getDate() + (day === 0 ? -6 : 1 - day));
  monday.setHours(0, 0, 0, 0);

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

function getMonthWeeks(year: number, month: number) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);

  const start = new Date(first);
  const offset = (first.getDay() + 6) % 7;
  start.setDate(first.getDate() - offset);

  const end = new Date(last);
  const endOffset = (7 - ((last.getDay() + 6) % 7) - 1);
  end.setDate(last.getDate() + endOffset);

  const weeks: Date[][] = [];
  const cursor = new Date(start);

  while (cursor <= end) {
    const week: Date[] = [];

    for (let i = 0; i < 7; i++) {
      week.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }

    weeks.push(week);
  }

  return weeks;
}

function formatDay(date: Date) {
  return date.toLocaleDateString("en-US", {
    day: "2-digit",
    weekday: "short",
  });
}

function monthName(date: Date) {
  return date.toLocaleDateString("en-US", { month: "short" });
}

// ===== SHARE CARD (story-size 1080 x 1920) =====
type ShareSubject = {
  name: string;
  color: string;
  seconds: number;
  targetHours: number;
};

type ShareThemeId = "ember" | "ocean" | "neon";

type Theme = {
  id: ShareThemeId;
  label: string;
  accent: string;
  accent2: string;
  bg: string;
};

const SHARE_THEMES: Theme[] = [
  { id: "ember", label: "Ember", accent: "#FF7628", accent2: "#FFC14D", bg: "#1a0d07" },
  { id: "ocean", label: "Ocean", accent: "#2196F3", accent2: "#5EEAD4", bg: "#07121d" },
  { id: "neon", label: "Neon", accent: "#A78BFA", accent2: "#F472B6", bg: "#150b21" },
];

type ShareCardInput = {
  username: string;
  subjects: ShareSubject[];
  theme?: ShareThemeId;
  siteLabel?: string;
};

const W = 1080;
const H = 1920;
const SANS = "ui-sans-serif, -apple-system, 'Segoe UI', Roboto, sans-serif";
const MONO = "ui-monospace, Menlo, Consolas, monospace";

// Mascot "Tapi" levels, driven by total study time.
const LEVELS = [
  { min: 0, rank: "BOOTING UP", bubble: "5 more mins?" },
  { min: 1200, rank: "WARMING UP", bubble: "warming up!" },
  { min: 3600, rank: "LOCKED IN", bubble: "locked in." },
  { min: 3 * 3600, rank: "ON FIRE", bubble: "no days off." },
  { min: 6 * 3600, rank: "ABSOLUTE BEAST", bubble: "built different." },
];

function getLevel(totalSeconds: number) {
  let level = 0;
  LEVELS.forEach((l, i) => {
    if (totalSeconds >= l.min) level = i;
  });
  return level;
}

function hexA(hex: string, a: number) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function setSpacing(ctx: CanvasRenderingContext2D, px: number) {
  (ctx as unknown as { letterSpacing: string }).letterSpacing = `${px}px`;
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}

function flamePath(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - s * 0.95);
  ctx.bezierCurveTo(cx + s * 0.25, cy - s * 0.55, cx + s * 0.85, cy - s * 0.25, cx + s * 0.8, cy + s * 0.25);
  ctx.bezierCurveTo(cx + s * 0.75, cy + s * 0.75, cx + s * 0.35, cy + s * 0.95, cx, cy + s * 0.95);
  ctx.bezierCurveTo(cx - s * 0.35, cy + s * 0.95, cx - s * 0.75, cy + s * 0.75, cx - s * 0.8, cy + s * 0.25);
  ctx.bezierCurveTo(cx - s * 0.85, cy - s * 0.25, cx - s * 0.25, cy - s * 0.55, cx, cy - s * 0.95);
  ctx.closePath();
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.3;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

// "Tapi" - a little flame spirit whose mood depends on study time.
function drawMascot(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, level: number, theme: Theme) {
  // ground shadow
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.ellipse(cx, cy + s * 1.12, s * 0.7, s * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();

  // sparkles around (more sparkles = higher level)
  const spots = [
    [-1.35, -0.7, 26], [1.4, -0.2, 30], [-1.2, 0.5, 18], [1.25, 0.8, 22],
    [-0.9, -1.1, 16], [0.95, -1.05, 20], [-1.55, -0.1, 14], [1.6, 0.4, 16],
  ];
  const count = Math.min(spots.length, 2 + level * 2);
  for (let i = 0; i < count; i++) {
    const [dx, dy, r] = spots[i];
    ctx.fillStyle = i % 2 === 0 ? theme.accent2 : "#ffffff";
    ctx.globalAlpha = 0.9;
    star(ctx, cx + dx * s * 0.8, cy + dy * s * 0.8, r);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // body with glow
  ctx.save();
  ctx.shadowColor = hexA(theme.accent, 0.85);
  ctx.shadowBlur = 70 + level * 15;
  const body = ctx.createLinearGradient(cx, cy - s, cx, cy + s);
  body.addColorStop(0, theme.accent2);
  body.addColorStop(1, theme.accent);
  ctx.fillStyle = body;
  flamePath(ctx, cx, cy, s);
  ctx.fill();
  ctx.restore();

  // inner highlight flame
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  flamePath(ctx, cx, cy + s * 0.25, s * 0.6);
  ctx.fill();

  const ink = "#2a1208";
  const ey = cy + s * 0.12;
  const ex = s * 0.27;
  const er = s * 0.14;

  if (level === 0) {
    // sleepy closed eyes
    ctx.strokeStyle = ink;
    ctx.lineWidth = s * 0.05;
    ctx.lineCap = "round";
    [-1, 1].forEach(side => {
      ctx.beginPath();
      ctx.arc(cx + side * ex, ey, er * 0.85, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    });
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = `800 ${Math.round(s * 0.28)}px ${SANS}`;
    ctx.textAlign = "left";
    ctx.fillText("z", cx + s * 0.62, cy - s * 0.5);
    ctx.font = `800 ${Math.round(s * 0.2)}px ${SANS}`;
    ctx.fillText("z", cx + s * 0.88, cy - s * 0.72);
    ctx.textAlign = "center";
  } else if (level <= 2) {
    [-1, 1].forEach(side => {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx + side * ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(cx + side * ex + side * -er * 0.1, ey + er * 0.1, er * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx + side * ex - er * 0.15, ey - er * 0.15, er * 0.2, 0, Math.PI * 2);
      ctx.fill();
    });
    if (level === 2) {
      // determined brows
      ctx.strokeStyle = ink;
      ctx.lineWidth = s * 0.055;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - ex - er, ey - er * 1.8);
      ctx.lineTo(cx - ex + er, ey - er * 1.3);
      ctx.moveTo(cx + ex + er, ey - er * 1.8);
      ctx.lineTo(cx + ex - er, ey - er * 1.3);
      ctx.stroke();
    }
  } else {
    // sunglasses = flex mode
    ctx.fillStyle = "#0a0a0a";
    [-1, 1].forEach(side => {
      rr(ctx, cx + side * ex - er * 1.4, ey - er * 1.0, er * 2.8, er * 2.0, er * 0.7);
      ctx.fill();
    });
    ctx.strokeStyle = "#0a0a0a";
    ctx.lineWidth = s * 0.04;
    ctx.beginPath();
    ctx.moveTo(cx - ex + er * 1.4, ey - er * 0.2);
    ctx.lineTo(cx + ex - er * 1.4, ey - er * 0.2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = s * 0.03;
    ctx.lineCap = "round";
    [-1, 1].forEach(side => {
      ctx.beginPath();
      ctx.moveTo(cx + side * ex - er * 0.7, ey - er * 0.6);
      ctx.lineTo(cx + side * ex - er * 0.2, ey - er * 0.6);
      ctx.stroke();
    });
  }

  // cheeks
  if (level > 0) {
    ctx.fillStyle = "rgba(255,80,110,0.35)";
    [-1, 1].forEach(side => {
      ctx.beginPath();
      ctx.ellipse(cx + side * (ex + er * 1.1), ey + er * 2.1, er * 0.7, er * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // mouth
  const my = ey + er * 2.5;
  if (level === 0) {
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(cx, my, s * 0.045, s * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (level <= 2) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = s * 0.05;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, my - s * 0.07, s * 0.13, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else {
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(cx, my - s * 0.09, s * 0.17, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ff6b81";
    ctx.beginPath();
    ctx.ellipse(cx, my + s * 0.04, s * 0.07, s * 0.04, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // crown for the top level
  if (level >= 4) {
    const w = s * 0.34;
    const h = s * 0.3;
    const bx = cx;
    const by = cy - s * 0.86;
    const pts: [number, number][] = [
      [-w, 0], [-w, -h], [-w / 2, -h * 0.45], [0, -h * 1.2], [w / 2, -h * 0.45], [w, -h], [w, 0],
    ];
    ctx.fillStyle = "#FFD54A";
    ctx.strokeStyle = "#8a5a00";
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    pts.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(bx + px, by + py);
      else ctx.lineTo(bx + px, by + py);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawBubble(ctx: CanvasRenderingContext2D, text: string, mascotX: number, mascotY: number, s: number) {
  ctx.font = `800 34px ${SANS}`;
  const bw = ctx.measureText(text).width + 60;
  const bh = 78;
  let bx = mascotX + s * 0.95;
  bx = Math.min(bx, W - 70 - bw);
  const by = mascotY - s * 1.0;

  ctx.save();
  ctx.translate(bx + bw / 2, by + bh / 2);
  ctx.rotate(-0.05);
  ctx.translate(-(bx + bw / 2), -(by + bh / 2));

  ctx.fillStyle = "#ffffff";
  rr(ctx, bx, by, bw, bh, 28);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(bx + 22, by + bh - 2);
  ctx.lineTo(bx + 72, by + bh - 2);
  ctx.lineTo(bx + 2, by + bh + 38);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#151515";
  ctx.textAlign = "center";
  ctx.fillText(text, bx + bw / 2, by + bh / 2 + 12);
  ctx.restore();
}

function drawShareCard(input: ShareCardInput): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const theme = SHARE_THEMES.find(t => t.id === input.theme) ?? SHARE_THEMES[0];
  const subjects = input.subjects;
  const totalSeconds = subjects.reduce((sum, s) => sum + s.seconds, 0);
  const level = getLevel(totalSeconds);
  const info = LEVELS[level];

  // ---------- background ----------
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, theme.bg);
  bg.addColorStop(1, "#070707");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W / 2, 600, 20, W / 2, 600, 760);
  glow.addColorStop(0, hexA(theme.accent, 0.3));
  glow.addColorStop(1, hexA(theme.accent, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(W / 2, H, 10, W / 2, H, 700);
  glow2.addColorStop(0, hexA(theme.accent2, 0.14));
  glow2.addColorStop(1, hexA(theme.accent2, 0));
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "rgba(255,255,255,0.05)";
  for (let x = 30; x < W; x += 60) {
    for (let y = 30; y < H; y += 60) {
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.textAlign = "center";

  // ---------- header ----------
  setSpacing(ctx, 10);
  ctx.fillStyle = theme.accent;
  ctx.font = `800 34px ${SANS}`;
  ctx.fillText("TAPASYA", W / 2, 292);
  setSpacing(ctx, 0);

  ctx.fillStyle = "#8a8a8a";
  ctx.font = `500 28px ${SANS}`;
  ctx.fillText(
    new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }),
    W / 2,
    338
  );

  // ---------- mascot + bubble ----------
  const mx = W / 2;
  const my = 560;
  const ms = 135;
  drawMascot(ctx, mx, my, ms, level, theme);
  drawBubble(ctx, info.bubble, mx, my, ms);
  ctx.textAlign = "center";

  // ---------- rank pill ----------
  ctx.font = `800 34px ${SANS}`;
  setSpacing(ctx, 6);
  const pillW = ctx.measureText(info.rank).width + 90;
  const pillX = (W - pillW) / 2;
  const pillY = 748;
  const pillGrad = ctx.createLinearGradient(pillX, 0, pillX + pillW, 0);
  pillGrad.addColorStop(0, theme.accent);
  pillGrad.addColorStop(1, theme.accent2);
  ctx.fillStyle = pillGrad;
  rr(ctx, pillX, pillY, pillW, 66, 33);
  ctx.fill();
  ctx.fillStyle = "#1a0d05";
  ctx.fillText(info.rank, W / 2 + 3, pillY + 45);
  setSpacing(ctx, 0);

  // ---------- username + time ----------
  ctx.fillStyle = "#e6e6e6";
  ctx.font = `700 46px ${SANS}`;
  ctx.fillText(fitText(ctx, `@${input.username || "student"}`, 800), W / 2, 900);

  ctx.save();
  ctx.shadowColor = hexA(theme.accent, 0.55);
  ctx.shadowBlur = 40;
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 170px ${MONO}`;
  ctx.fillText(formatTime(totalSeconds), W / 2, 1060);
  ctx.restore();

  ctx.fillStyle = "#8a8a8a";
  ctx.font = `500 32px ${SANS}`;
  ctx.fillText("focused study time today", W / 2, 1112);

  // ---------- stat chips ----------
  const totalTargetSeconds = subjects.reduce((sum, s) => sum + (s.targetHours || 0) * 3600, 0);
  const goalPct = totalTargetSeconds > 0 ? Math.min(999, Math.round((totalSeconds / totalTargetSeconds) * 100)) : null;
  const studied = subjects.filter(s => s.seconds > 0);
  const top = [...studied].sort((a, b) => b.seconds - a.seconds)[0];

  const chips = [
    { value: goalPct === null ? "—" : `${goalPct}%`, label: "DAILY GOAL", color: theme.accent2 },
    { value: String(studied.length), label: "SUBJECTS", color: "#ffffff" },
    { value: top ? top.name : "—", label: "MVP SUBJECT", color: "#ffffff" },
  ];
  const chipW = 293;
  const chipH = 118;
  const chipY = 1170;
  chips.forEach((chip, i) => {
    const x = 80 + i * (chipW + 20);
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    rr(ctx, x, chipY, chipW, chipH, 24);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.1)";
    ctx.lineWidth = 2;
    rr(ctx, x, chipY, chipW, chipH, 24);
    ctx.stroke();

    ctx.fillStyle = chip.color;
    ctx.font = `800 48px ${SANS}`;
    ctx.fillText(fitText(ctx, chip.value, chipW - 36), x + chipW / 2, chipY + 62);

    setSpacing(ctx, 3);
    ctx.fillStyle = "#808080";
    ctx.font = `700 21px ${SANS}`;
    ctx.fillText(chip.label, x + chipW / 2 + 1, chipY + 97);
    setSpacing(ctx, 0);
  });

  // ---------- subject bars ----------
  const rows = [...studied].sort((a, b) => b.seconds - a.seconds).slice(0, 3);
  if (rows.length === 0) {
    ctx.fillStyle = "#777777";
    ctx.font = `500 34px ${SANS}`;
    ctx.fillText("Start a timer to build your card", W / 2, 1440);
  } else {
    const maxSeconds = rows[0].seconds;
    rows.forEach((subject, i) => {
      const y = 1366 + i * 92;
      ctx.textAlign = "left";
      ctx.fillStyle = "#e0e0e0";
      ctx.font = `700 30px ${SANS}`;
      ctx.fillText(fitText(ctx, subject.name, 560), 80, y);

      ctx.textAlign = "right";
      ctx.fillStyle = "#bdbdbd";
      ctx.font = `600 30px ${MONO}`;
      ctx.fillText(formatTime(subject.seconds), W - 80, y);

      ctx.fillStyle = "rgba(255,255,255,0.08)";
      rr(ctx, 80, y + 20, W - 160, 16, 8);
      ctx.fill();

      ctx.save();
      ctx.shadowColor = hexA(subject.color, 0.6);
      ctx.shadowBlur = 16;
      ctx.fillStyle = subject.color;
      rr(ctx, 80, y + 20, Math.max(16, ((W - 160) * subject.seconds) / maxSeconds), 16, 8);
      ctx.fill();
      ctx.restore();
    });
    ctx.textAlign = "center";
  }

  // ---------- footer / CTA ----------
  ctx.textAlign = "center";
  ctx.fillStyle = "#b5b5b5";
  ctx.font = `600 32px ${SANS}`;
  ctx.fillText("Don't study alone. Study together.", W / 2, 1660);

  const label = (input.siteLabel || "tapasya").toUpperCase();
  ctx.font = `800 30px ${SANS}`;
  setSpacing(ctx, 4);
  const urlW = ctx.measureText(label).width + 80;
  const urlX = (W - urlW) / 2;
  const urlGrad = ctx.createLinearGradient(urlX, 0, urlX + urlW, 0);
  urlGrad.addColorStop(0, theme.accent);
  urlGrad.addColorStop(1, theme.accent2);
  ctx.fillStyle = urlGrad;
  rr(ctx, urlX, 1696, urlW, 64, 32);
  ctx.fill();
  ctx.fillStyle = "#1a0d05";
  ctx.fillText(label, W / 2 + 2, 1738);
  setSpacing(ctx, 0);

  return canvas;
}

export default function Home() {
  const [subjects, setSubjects] = useState<Subject[]>(INITIAL_SUBJECTS);
  const [subjectsLoaded, setSubjectsLoaded] = useState(false);
  const savedSubjectConfigRef = useRef("");
  const { tasks, setTasks, syncError } = useSyncedTasks();
  const [activeSubject, setActiveSubject] = useState<number | null>(null);
  const [activeSessionStartedAt, setActiveSessionStartedAt] = useState<string | null>(null);
  // Shown above the timer when the server ended or replaced this timer
  const [timerNotice, setTimerNotice] = useState("");
  // start / stop calls run one after another, and a newer click makes an older answer obsolete
  const timerCallChain = useRef<Promise<unknown>>(Promise.resolve());
  const timerCallSeq = useRef(0);
  const activeSubjectRef = useRef<number | null>(null);

  const [ready, setReady] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [todayLabel, setTodayLabel] = useState("");
  const [todayKey, setTodayKey] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [week, setWeek] = useState<Date[]>([]);

  const [calendarStart, setCalendarStart] = useState<Date | null>(null);
  const [calendarSelectedDate, setCalendarSelectedDate] = useState("");
  const [calendarModal, setCalendarModal] = useState(false);

  const [selectedTab, setSelectedTab] = useState("Timer");
    // Focus mode: while the timer runs, show only Timer, with live room + today's tasks beside it
  const [focusMode, setFocusMode] = useState(true);
  const focusLocked = focusMode && activeSubject !== null;
  useEffect(() => {
    try { if (localStorage.getItem("tapasya-focus-mode") === "off") setFocusMode(false); } catch {}
  }, []);
  const toggleFocusMode = () => setFocusMode(on => {
    const next = !on;
    try { localStorage.setItem("tapasya-focus-mode", next ? "on" : "off"); } catch {}
    return next;
  });
  useEffect(() => {
    if (focusLocked && selectedTab !== "Timer") setSelectedTab("Timer");
  }, [focusLocked, selectedTab]);
  const [menuId, setMenuId] = useState<number | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [appTheme, setAppTheme] = useState<"dark" | "light">("dark");
  const [backgroundEnabled, setBackgroundEnabled] = useState(false);
  const [themeReady, setThemeReady] = useState(false);
  const [profileUsername, setProfileUsername] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [dailyGoalHours, setDailyGoalHours] = useState<number | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [breakDialog, setBreakDialog] = useState<{ mode: "stop" | "logout" | "recovery"; startedAt: string | null } | null>(null);
  const [selectedBreakReason, setSelectedBreakReason] = useState("Short break");
  const [breakOtherText, setBreakOtherText] = useState("");
  const [breakSaving, setBreakSaving] = useState(false);
  // Offer to add back time when the server closed a session while the person was still studying
  const [recoveryOffer, setRecoveryOffer] = useState<{
    startedAt: string; subject: string; gapMinutes: number; fallbackToBreak: boolean;
  } | null>(null);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryError, setRecoveryError] = useState("");

  // Share study card
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareImage, setShareImage] = useState("");
  const [shareTheme, setShareTheme] = useState<ShareThemeId>("ember");

  // Personal analytics: recorded focus sessions + device-local in-app navigation.
  const [analyticsRange, setAnalyticsRange] = useState<"today" | "7d" | "30d">("today");
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState("");
  const [analyticsSessions, setAnalyticsSessions] = useState<Array<{
    id: string; subject_name: string; started_at: string; ended_at: string | null;
    break_reason?: string | null; end_type?: string | null; last_heartbeat_at?: string | null;
  }>>([]);
  const [appActivity, setAppActivity] = useState<Array<{ tab: string; at: string }>>([]);
  const [analyticsRefresh, setAnalyticsRefresh] = useState(0);

  // World page: live public study activity (opt-in visibility is enforced by RLS).
  const [worldSessions, setWorldSessions] = useState<WorldStudySession[]>([]);
  const [worldTimezones, setWorldTimezones] = useState<Record<string, string>>({});
  // The viewer's saved time zone (empty = use this device's zone)
  const [myTimezone, setMyTimezone] = useState("");
  const [worldLoading, setWorldLoading] = useState(false);
  const [worldError, setWorldError] = useState("");

  // Today's personal totals use the same global session records as the World page.
  const [todayStudySessions, setTodayStudySessions] = useState<WorldStudySession[]>([]);
  const [dailyNow, setDailyNow] = useState(0);

  const [subjectModal, setSubjectModal] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState<number | null>(null);
  const [subjectName, setSubjectName] = useState("");
  const [subjectColor, setSubjectColor] = useState(COLORS[0]);
  const [target, setTarget] = useState("2");

  const [taskModal, setTaskModal] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskSubject, setTaskSubject] = useState("");
  const [taskDate, setTaskDate] = useState("");

  // Restore and persist the app appearance without changing study data.
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem("tapasya-app-theme");
      if (savedTheme === "light" || savedTheme === "dark") setAppTheme(savedTheme);
      const savedBackground = localStorage.getItem("tapasya-background-enabled");
      if (savedBackground === "true") setBackgroundEnabled(true);
    } catch (error) { console.error("Could not load appearance preference:", error); }
    finally { setThemeReady(true); }
  }, []);

  useEffect(() => {
    if (!themeReady) return;
    try { localStorage.setItem("tapasya-app-theme", appTheme); }
    catch (error) { console.error("Could not save appearance preference:", error); }
  }, [appTheme, themeReady]);

  useEffect(() => {
    if (!themeReady) return;
    try { localStorage.setItem("tapasya-background-enabled", String(backgroundEnabled)); }
    catch (error) { console.error("Could not save background preference:", error); }
  }, [backgroundEnabled, themeReady]);

  // Enforce authentication AND completed onboarding before the dashboard mounts.
  // A valid Google session alone is not enough: username, exam and age are required.
  useEffect(() => {
    let active = true;

    const checkSessionAndProfile = async () => {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (!active) return;

      if (sessionError || !sessionData.session) {
        window.location.replace("/auth");
        return;
      }

      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (!active) return;

      if (userError || !userData.user) {
        window.location.replace("/auth");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("username, exam, age")
        .eq("id", userData.user.id)
        .maybeSingle();

      if (!active) return;

      if (profileError) {
        console.error("Dashboard profile verification failed:", profileError);
        window.location.replace("/auth?error=profile");
        return;
      }

      const hasUsername =
        typeof profile?.username === "string" && profile.username.trim().length > 0;
      const hasExam =
        typeof profile?.exam === "string" && profile.exam.trim().length > 0;
      const hasAge =
        profile?.age !== null &&
        profile?.age !== undefined &&
        Number.isFinite(Number(profile.age));

      if (!hasUsername || !hasExam || !hasAge) {
        window.location.replace("/auth/setup");
        return;
      }

      setAuthReady(true);
    };

    void checkSessionAndProfile();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (!active) return;

      if (event === "SIGNED_OUT") {
        window.location.replace("/auth");
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Load profile identity and exam-based subjects from Supabase.
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;

    const loadProfile = async () => {
      const { data: sessionData, error } = await supabase.auth.getSession();
const data = { user: sessionData.session?.user ?? null };
      if (error || !data.user || cancelled) return;

      const user = data.user;
      setProfileEmail(user.email ?? "");

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("username, exam, subjects")
        .eq("id", user.id)
        .maybeSingle();

      if (cancelled) return;
      if (profileError) console.error("Could not load profile subjects:", profileError);
      setProfileUsername(
        typeof profile?.username === "string" && profile.username.trim()
          ? profile.username.trim()
          : "Student"
      );

      // Daily goal is loaded separately so a missing column never breaks the rest of the profile
      const { data: goalRow, error: goalError } = await supabase
        .from("profiles")
        .select("daily_goal_hours")
        .eq("id", user.id)
        .maybeSingle();
      if (!cancelled && !goalError && goalRow?.daily_goal_hours != null) {
        setDailyGoalHours(Number(goalRow.daily_goal_hours));
      }

      try {
        const savedSubjectsRaw = localStorage.getItem("tapasya-subjects");
        const savedSubjects = savedSubjectsRaw ? JSON.parse(savedSubjectsRaw) : null;
        const localList = Array.isArray(savedSubjects) ? savedSubjects : [];
        const remoteList = Array.isArray(profile?.subjects) ? profile.subjects : [];

        const normalize = (items: any[]): Subject[] => items
          .filter(item => item && typeof item.name === "string" && item.name.trim())
          .map((item, index) => ({
            id: Number(item.id) || index + 1,
            name: item.name.trim(),
            color: typeof item.color === "string" ? item.color : COLORS[index % COLORS.length],
            seconds: Math.max(0, Number(item.seconds) || 0),
            targetHours: Math.max(0, Number(item.targetHours) || 1),
          }));

        let chosen: Subject[];
        if (remoteList.length > 0) {
          const localByName = new Map<string, Subject>(normalize(localList).map(item => [item.name.toLowerCase(), item] as const));
          chosen = normalize(remoteList).map((item, index) => {
            const local = localByName.get(item.name.toLowerCase());
            return { ...item, id: item.id || local?.id || index + 1, seconds: local?.seconds ?? item.seconds };
          });
        } else {
          const oldDefault = localList.length === 3 &&
            ["PHYSICS", "CHEMISTRY", "MATHS"].every(name =>
              localList.some((item: any) => String(item?.name || "").toUpperCase() === name)
            );
          chosen = localList.length > 0 && !oldDefault
            ? normalize(localList)
            : createDefaultSubjects(profile?.exam || "Other");
        }

        if (!cancelled) {
          setSubjects(chosen);
          setSubjectsLoaded(true);
        }
      } catch (loadError) {
        console.error("Could not restore subjects:", loadError);
        if (!cancelled) {
          setSubjects(createDefaultSubjects(profile?.exam || "Other"));
          setSubjectsLoaded(true);
        }
      }
    };

    void loadProfile();
    return () => { cancelled = true; };
  }, [authReady]);

  const finishLogout = async (reason: string) => {
    if (loggingOut) return;
    setLoggingOut(true);

    try {
      const { data: authData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;

      if (authData.user) {
        // The server closes the open session (time from the server clock, one place)
        const { error: stopError } = await supabase.rpc("stop_study_session", { p_reason: reason, p_end_type: "logout" });
        if (stopError) throw stopError;
      }

      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      window.location.assign("/auth");
    } catch (error) {
      console.error("Could not complete logout and close study sessions:", error);
      setLoggingOut(false);
      setSelectedBreakReason(reason);
      setBreakDialog({ mode: "logout", startedAt: activeSessionStartedAt });
    }
  };

  const handleLogout = () => {
    if (loggingOut) return;
    setProfileMenuOpen(false);
    setSelectedBreakReason("Short break");
    setBreakDialog({ mode: "logout", startedAt: activeSessionStartedAt });
  };

  const saveBreakReason = async () => {
    if (!breakDialog || breakSaving) return;
    setBreakSaving(true);
    const reason = selectedBreakReason === "Other" && breakOtherText.trim()
      ? `Other: ${breakOtherText.trim()}`
      : selectedBreakReason;

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (authData.user && breakDialog.startedAt && (breakDialog.mode === "recovery" || breakDialog.mode === "stop")) {
        const { error: reasonError } = await supabase.rpc("set_session_break_reason", {
          p_started_at: breakDialog.startedAt,
          p_reason: reason,
          // a recovery answer keeps the session's own end type ("unexpected"); a stop is a manual stop
          p_end_type: breakDialog.mode === "stop" ? "manual" : null,
        });
        if (reasonError) throw reasonError;
      }

      const mode = breakDialog.mode;
      setBreakDialog(null);
      setBreakOtherText("");
      if (mode === "logout") await finishLogout(reason);
    } catch (error) {
      console.error("Could not save break reason:", error);
      // Keep the dialog open so the user can retry.
    } finally {
      setBreakSaving(false);
    }
  };

  const addRecoveredTime = async (minutes: number) => {
    if (!recoveryOffer || recoveryBusy) return;
    setRecoveryBusy(true);
    setRecoveryError("");
    try {
      const { data, error } = await supabase.rpc("recover_study_session", {
        p_started_at: recoveryOffer.startedAt,
        p_minutes: minutes,
      });
      if (error) throw error;
      const result = (Array.isArray(data) ? data[0] : data) as { status?: string } | null;
      if (result?.status === "ok") {
        setTimerNotice(`Added ${minutes} min to your session.`);
        setRecoveryOffer(null);
        return;
      }
      const reasons: Record<string, string> = {
        limit: "You have reached the limit for added time (3 h per session, 4 h per day).",
        overlap: "That time overlaps another session of yours.",
        future: "That is more than the time that has passed.",
        not_found: "This session can no longer be changed.",
      };
      setRecoveryError(reasons[result?.status ?? ""] ?? "Could not add the time.");
    } catch (recoveryFailure) {
      console.error("Could not add the missing time:", recoveryFailure);
      setRecoveryError("Could not add the time. Check your connection and try again.");
    } finally {
      setRecoveryBusy(false);
    }
  };

  const declineRecovery = () => {
    const offer = recoveryOffer;
    setRecoveryOffer(null);
    if (offer?.fallbackToBreak) {
      setSelectedBreakReason("Short break");
      setBreakDialog(current => current ?? { mode: "recovery", startedAt: offer.startedAt });
    }
  };

  // Initialize dates and load saved data only on the client.
  useEffect(() => {
    const now = new Date();
    const currentKey = dateKey(now);

    setTodayKey(currentKey);
    setSelectedDate(currentKey);
    setCalendarSelectedDate(currentKey);
    setTaskDate(currentKey);
    setWeek(getWeek(now));
    setCalendarStart(new Date(now.getFullYear(), now.getMonth(), 1));

    setTodayLabel(
      now.toLocaleDateString("en-US", {
        weekday: "short",
        month: "2-digit",
        day: "2-digit",
      })
    );

    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready || !subjectsLoaded || !authReady) return;

    try {
      localStorage.setItem("tapasya-subjects", JSON.stringify(subjects));
    } catch (error) {
      console.error("Could not save local subjects:", error);
    }

    // Save subject settings only; the timer ticks every second and should not cause DB writes.
    const config = subjects.map(({ id, name, color, targetHours }) => ({ id, name, color, targetHours }));
    const signature = JSON.stringify(config);
    if (signature === savedSubjectConfigRef.current) return;
    savedSubjectConfigRef.current = signature;

    void (async () => {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) return;
      const { error } = await supabase
        .from("profiles")
        .update({ subjects: config })
        .eq("id", authData.user.id);
      if (error) {
        console.error("Could not sync subjects to profile:", error);
        savedSubjectConfigRef.current = "";
      }
    })();
  }, [subjects, ready, subjectsLoaded, authReady]);

  // Use one stop path for every timer control so the break prompt is consistent.
  const stopActiveStudySession = () => {
    if (activeSubject === null) return;
    const startedAt = activeSessionStartedAt;
    timerCallSeq.current += 1;
    setActiveSubject(null);
    setActiveSessionStartedAt(null);
    setSelectedBreakReason("Short break");
    setBreakOtherText("");
    setBreakDialog({ mode: "stop", startedAt });

    // The server closes the session. If the start call has not answered yet, it waits for it.
    timerCallChain.current = timerCallChain.current.catch(() => undefined).then(async () => {
      const { data, error } = await supabase.rpc("stop_study_session", { p_reason: null, p_end_type: "manual" });
      if (error) {
        console.error("Could not stop the study session on the server:", error);
        return;
      }
      const stopped = data as { started_at?: string } | null;
      if (stopped?.started_at) {
        // the "why did you stop" answer needs to know which session it belongs to
        setBreakDialog(current => current && current.mode === "stop" && !current.startedAt
          ? { ...current, startedAt: stopped.started_at as string }
          : current);
      }
    });
  };

  // Save the custom daily goal to Supabase (null = go back to the sum of subject targets).
  const saveDailyGoal = async (hours: number | null) => {
    const previous = dailyGoalHours;
    setDailyGoalHours(hours);
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) { setDailyGoalHours(previous); return; }
    const { error } = await supabase
      .from("profiles")
      .update({ daily_goal_hours: hours })
      .eq("id", authData.user.id);
    if (error) {
      console.error("Could not save daily goal:", error);
      setDailyGoalHours(previous);
    }
  };

  // One timestamp is shared by the dashboard timer, group sessions, World, and live presence.
  const toggleSubjectTimer = (subjectId: number) => {
    if (activeSubject === subjectId) {
      stopActiveStudySession();
      return;
    }

    const subject = subjects.find(item => item.id === subjectId);
    if (!subject) return;

    // The timer shows immediately. The start time comes from the server, and the heartbeat
    // waits for it (it only runs while activeSessionStartedAt is set).
    const callId = ++timerCallSeq.current;
    setTimerNotice("");
    setActiveSessionStartedAt(null);
    setActiveSubject(subjectId);

    timerCallChain.current = timerCallChain.current.catch(() => undefined).then(async () => {
      const { data, error } = await supabase.rpc("start_study_session", { p_subject: subject.name });
      if (timerCallSeq.current !== callId) return; // a newer start or a stop took over
      const started = data as { started_at?: string } | null;
      if (error || !started?.started_at) {
        console.error("Could not start the study session:", error);
        setActiveSubject(null);
        setActiveSessionStartedAt(null);
        setTimerNotice("Could not start the timer. Check your connection and try again.");
        return;
      }
      setActiveSessionStartedAt(started.started_at);
    });
  };

  // Share the timer with the Tapasya Focus extension and save what it records.
  // Keep this tab from being put to sleep while the timer runs
  useKeepTabAwake(activeSubject !== null);

  useTapasyaExtension({
    ready: authReady,
    running: activeSubject !== null,
    subject: subjects.find(subject => subject.id === activeSubject)?.name ?? "",
    startedAt: activeSessionStartedAt,
  });

  // If the server closed this session by itself ("unexpected": the tab slept, the connection dropped),
  // offer to add the missing time back. Returns true when the offer was shown.
  const offerRecovery = useCallback(async (startedAt: string, fallbackToBreak: boolean): Promise<boolean> => {
    const { data: sessionData } = await supabase.auth.getSession();
    const uid = sessionData.session?.user.id;
    if (!uid) return false;
    const { data, error } = await supabase
      .from("global_study_sessions")
      .select("started_at, ended_at, end_type, subject_name")
      .eq("user_id", uid)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data || data.end_type !== "unexpected" || !data.ended_at) return false;
    if (Math.abs(new Date(data.started_at).getTime() - new Date(startedAt).getTime()) > 1000) return false;

    const gapMinutes = Math.floor((Date.now() - new Date(data.ended_at).getTime()) / 60_000);
    if (gapMinutes < 2 || gapMinutes > 12 * 60) return false;

    // Ask only once per session
    const key = `tapasya-recovery-offered:${uid}`;
    try {
      if (localStorage.getItem(key) === data.started_at) return false;
      localStorage.setItem(key, data.started_at);
    } catch (storageError) {
      console.warn("Could not remember the recovery offer:", storageError);
    }

    setRecoveryError("");
    setRecoveryOffer({ startedAt: data.started_at, subject: data.subject_name || "study", gapMinutes, fallbackToBreak });
    return true;
  }, []);

  // Keep the session alive while this focus timer is running. The server decides what happened:
  //  - "ok"        refreshed
  //  - "reopened"  the cleanup job closed it by mistake after a short silence: it is open again
  //  - "replaced"  another tab or device started a newer session: this timer stops
  //  - "none"      the session is closed on the server (stopped elsewhere, or a long silence): this timer stops
  // A heartbeat is sent every 3 minutes, and straight away when the tab becomes visible / the network is back.
  // A hung request never blocks the next heartbeats.
  useEffect(() => {
    if (!authReady || activeSubject === null || !activeSessionStartedAt) return;

    let disposed = false;
    let inFlightSince = 0;                       // 0 = no heartbeat running
    const REQUEST_TIMEOUT_MS = 15_000;

    const withTimeout = <T,>(work: PromiseLike<T>) =>
      Promise.race([
        Promise.resolve(work),
        new Promise<never>((_, reject) => {
          window.setTimeout(() => reject(new Error("heartbeat request timed out")), REQUEST_TIMEOUT_MS);
        }),
      ]);

    const sendHeartbeat = async () => {
      if (disposed) return;
      // a previous heartbeat is still running, unless it has clearly hung
      if (inFlightSince && Date.now() - inFlightSince < REQUEST_TIMEOUT_MS + 5_000) return;
      inFlightSince = Date.now();

      try {
        const { data, error } = await withTimeout(
          supabase.rpc("heartbeat_study_session", { p_started_at: activeSessionStartedAt })
        );
        if (disposed) return;
        if (error) {
          console.error("Could not send the study heartbeat:", error);
          return;
        }

        const result = (Array.isArray(data) ? data[0] : data) as { status?: string } | null;
        if (result?.status === "replaced" || result?.status === "none") {
          timerCallSeq.current += 1;
          setActiveSubject(null);
          setActiveSessionStartedAt(null);
          setTimerNotice(result.status === "replaced"
            ? "This timer stopped because a timer was started on another tab or device."
            : "Your timer stopped because the connection was lost for a while. The time up to then is saved.");
          // The tab may have been asleep while the person kept studying: offer to add that time back
          if (result.status === "none") void offerRecovery(activeSessionStartedAt, false);
        }
      } catch (heartbeatError) {
        console.error("Study session heartbeat failed:", heartbeatError);
      } finally {
        inFlightSince = 0;
      }
    };

    // Send one immediately, then every 3 minutes.
    void sendHeartbeat();
    const interval = window.setInterval(() => { void sendHeartbeat(); }, 180_000);
    const handleWake = () => { if (document.visibilityState === "visible") void sendHeartbeat(); };
    const handleOnline = () => { void sendHeartbeat(); };

    document.addEventListener("visibilitychange", handleWake);
    window.addEventListener("focus", handleWake);
    window.addEventListener("online", handleOnline);
    // Chrome fires "resume" when it wakes a frozen tab: tell the server right away
    document.addEventListener("resume", handleOnline);

    return () => {
      disposed = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleWake);
      window.removeEventListener("focus", handleWake);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("resume", handleOnline);
    };
  }, [authReady, activeSubject, activeSessionStartedAt, offerRecovery]);

  useEffect(() => { activeSubjectRef.current = activeSubject; }, [activeSubject]);

  // After a reload (or opening Tapasya on another device), pick up the session that is still
  // running on the server instead of starting from zero.
  useEffect(() => {
    if (!authReady || !subjectsLoaded) return;
    let cancelled = false;

    const restoreRunningSession = async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData.session?.user.id;
      if (!userId || cancelled) return;

      const { data, error } = await supabase
        .from("global_study_sessions")
        .select("started_at, subject_name, last_heartbeat_at")
        .eq("user_id", userId)
        .is("ended_at", null)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error || !data || cancelled) return;
      if (activeSubjectRef.current !== null) return; // the user already pressed start

      // Only a session that is still alive; a silent one is left to the cleanup job
      const lastSeen = new Date(data.last_heartbeat_at ?? data.started_at).getTime();
      if (Date.now() - lastSeen >= HEARTBEAT_STALE_MS) return;

      const subject = subjects.find(item => item.name.trim().toLowerCase() === String(data.subject_name).trim().toLowerCase());
      if (!subject) return;

      timerCallSeq.current += 1;
      setActiveSessionStartedAt(data.started_at);
      setActiveSubject(subject.id);
    };

    void restoreRunningSession();
    return () => { cancelled = true; };
    // run once when the account and subjects are ready
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, subjectsLoaded]);

  // Ask once why the last session was interrupted (tab or browser closed).
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    const checkUnexpectedSession = async () => {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user || cancelled) return;
      // Only the most recent session matters. Older unanswered ones are ignored.
      const { data, error } = await supabase
        .from("global_study_sessions")
        .select("started_at, end_type, break_reason")
        .eq("user_id", authData.user.id)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) {
        console.error("Could not check for an interrupted session:", error.code, error.message);
        return;
      }
      if (cancelled || !data || data.end_type !== "unexpected" || data.break_reason) return;

      // First offer to add the missing time; if that is declined (or not possible) the usual break question follows
      if (await offerRecovery(data.started_at, true)) return;

      const key = `tapasya-break-asked:${authData.user.id}`;
      let asked = false;
      try {
        asked = localStorage.getItem(key) === data.started_at;
        localStorage.setItem(key, data.started_at);
      } catch (storageError) {
        console.warn("Could not remember the break question:", storageError);
      }
      // Refreshing the page is not a break
      const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
      if (asked || navigation?.type === "reload") return;

      setSelectedBreakReason("Short break");
      setBreakDialog(current => current ?? { mode: "recovery", startedAt: data.started_at });
    };
    void checkUnexpectedSession();
    return () => { cancelled = true; };
  }, [authReady, offerRecovery]);


  // Record in-app navigation locally. This tracks Tapasya sections, not browser tabs.
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    const recordTabVisit = async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const data = { user: sessionData.session?.user ?? null };
      if (cancelled || !data.user) return;
      const key = `tapasya-app-activity:${data.user.id}`;
      try {
        const raw = localStorage.getItem(key);
        const previous = raw ? JSON.parse(raw) : [];
        const events = Array.isArray(previous) ? previous : [];
        const next = [...events, { tab: selectedTab, at: new Date().toISOString() }].slice(-3000);
        localStorage.setItem(key, JSON.stringify(next));
        setAppActivity(next);
      } catch (error) {
        console.error("Could not record app navigation:", error);
      }
    };
    void recordTabVisit();
    return () => { cancelled = true; };
  }, [authReady, selectedTab]);

  // Load this user's focus sessions for the selected analytics period.
  useEffect(() => {
    if (!authReady || selectedTab !== "Analysis") return;
    let cancelled = false;
    const loadPersonalAnalytics = async () => {
      setAnalyticsLoading(true);
      setAnalyticsError("");
      const { data: sessionData, error: authError } = await supabase.auth.getSession();
const authData = { user: sessionData.session?.user ?? null };
      if (authError || !authData.user) {
        if (!cancelled) {
          setAnalyticsError("Could not verify your account. Please refresh and try again.");
          setAnalyticsLoading(false);
        }
        return;
      }

      const rangeStartMs = analyticsRangeStart(Date.now(), analyticsRange, myTimezone);
      const startIso = new Date(rangeStartMs).toISOString();

      try {
        const [{ data: sessions, error: sessionError }, { data: legacySessions, error: legacyError }] = await Promise.all([
          supabase
            .from("global_study_sessions")
            .select("id, subject_name, started_at, ended_at, break_reason, end_type, last_heartbeat_at")
            .eq("user_id", authData.user.id)
            // sessions that overlap the period, including one that started before midnight
            .or(`ended_at.is.null,ended_at.gte.${startIso}`)
            .order("started_at", { ascending: true })
            .limit(2000),
          supabase
            .from("study_sessions")
            .select("id, started_at, ended_at")
            .eq("user_id", authData.user.id)
            .or(`ended_at.is.null,ended_at.gte.${startIso}`)
            .order("started_at", { ascending: true })
            .limit(2000)
        ]);

        if (sessionError) throw sessionError;
        if (legacyError) console.warn("Could not load older group study history:", legacyError);
        if (cancelled) return;

        const key = `tapasya-app-activity:${authData.user.id}`;
        let localEvents: Array<{ tab: string; at: string }> = [];
        try {
          const raw = localStorage.getItem(key);
          const parsed = raw ? JSON.parse(raw) : [];
          if (Array.isArray(parsed)) localEvents = parsed.filter(
            (item: any) => item && typeof item.tab === "string" && typeof item.at === "string"
          );
        } catch (storageError) {
          console.warn("Could not read local app activity:", storageError);
        }

        const combinedSessions = [
          ...((sessions ?? []) as typeof analyticsSessions),
          ...((legacySessions ?? []).map(row => ({
            id: `legacy-${row.id}`,
            subject_name: "Study session",
            started_at: row.started_at,
            ended_at: row.ended_at,
            break_reason: null,
            end_type: null,
          })))
        ];
        const uniqueSessions = new Map<string, typeof combinedSessions[number]>();
        combinedSessions.forEach(session => {
          const key = `${session.started_at}:${session.ended_at ?? "active"}`;
          const existing = uniqueSessions.get(key);
          if (!existing || (existing.id.startsWith("legacy-") && !session.id.startsWith("legacy-"))) {
            uniqueSessions.set(key, session);
          }
        });
        setAnalyticsSessions(Array.from(uniqueSessions.values()).sort(
          (a, b) => new Date(a.started_at).getTime() - new Date(b.started_at).getTime()
        ));
        setAppActivity(localEvents);
      } catch (error) {
        console.error("Could not load personal analytics:", error);
        if (!cancelled) setAnalyticsError("Study history could not be loaded. Check your Supabase connection and try again.");
      } finally {
        if (!cancelled) setAnalyticsLoading(false);
      }
    };

    void loadPersonalAnalytics();
    return () => { cancelled = true; };
  }, [authReady, selectedTab, analyticsRange, analyticsRefresh, myTimezone]);

  // Load this user's sessions for today. The Timer page uses this same source
  // as World, so its daily total cannot drift from the World daily total.
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    let timezone = "";
    let uid = "";
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let channelSeq = 0;
    let lastLoadAt = 0;
    let trailing: number | undefined;
    // Ids of today's sessions that were still open at the last load
    let openIds = new Set<string>();

    const loadTodayStudySessions = async () => {
      if (!uid || cancelled) return;
      lastLoadAt = Date.now();

      // "Today" = midnight to midnight in the user's saved time zone (device zone if none)
      const day = zonedDayBounds(Date.now(), timezone);
      const { data, error } = await supabase
        .from("global_study_sessions")
        .select("id, user_id, username, subject_name, started_at, ended_at, last_heartbeat_at")
        .eq("user_id", uid)
        .lt("started_at", new Date(day.end).toISOString())
        // include a session that began before midnight and is still running / ended today
        .or(`ended_at.is.null,ended_at.gte.${new Date(day.start).toISOString()}`)
        .order("started_at", { ascending: true })
        .limit(2000);

      if (cancelled) return;
      if (error) {
        console.error("Could not load today's Timer study sessions:", error);
        return;
      }
      const rows = (data ?? []) as WorldStudySession[];
      openIds = new Set(rows.filter(row => !row.ended_at).map(row => row.id));
      setTodayStudySessions(rows);
    };

    // At most one reload every 5 seconds. A change that arrives sooner is not lost:
    // it is reloaded once, right after the 5 seconds are over.
    const requestLoad = () => {
      const wait = 5000 - (Date.now() - lastLoadAt);
      if (wait <= 0) { void loadTodayStudySessions(); return; }
      if (trailing !== undefined) return;
      trailing = window.setTimeout(() => { trailing = undefined; void loadTodayStudySessions(); }, wait);
    };

    // Only this user's own rows are pushed to this tab. A heartbeat only changes last_heartbeat_at of a
    // session this tab already knows is open, so it needs no reload. A start, a stop, a reopen or a
    // session this tab does not know yet still reloads.
    const subscribe = () => {
      if (channel || !uid || cancelled) return;
      channelSeq += 1;
      channel = supabase
        .channel(`tapasya-timer-daily-study:${uid}:${channelSeq}`)
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "global_study_sessions",
          filter: `user_id=eq.${uid}`,
        }, payload => {
          const row = payload.new as { id?: string; ended_at?: string | null } | null;
          if (payload.eventType === "UPDATE" && row?.id && !row.ended_at && openIds.has(row.id)) return;
          requestLoad();
        })
        .subscribe();
    };

    // A hidden tab shows nothing, so it does not need the live connection. It is opened again,
    // and the data reloaded, when the tab becomes visible.
    const unsubscribe = () => {
      if (!channel) return;
      void supabase.removeChannel(channel);
      channel = null;
    };

    // Read the saved time zone once, then load today's sessions. If the profile column
    // does not exist yet (or the read fails) the device's own zone is used.
    void (async () => {
      const { data: authData } = await supabase.auth.getSession();
      uid = authData.session?.user.id ?? "";
      if (uid) {
        const { data: profileRow, error: zoneError } = await supabase
          .from("profiles").select("timezone").eq("id", uid).maybeSingle();
        if (!zoneError && typeof profileRow?.timezone === "string") timezone = profileRow.timezone;
      }
      if (cancelled) return;
      setMyTimezone(timezone);
      await loadTodayStudySessions();
      if (!uid || cancelled) return;
      if (!document.hidden) subscribe();
    })();
    // Safety net in case a realtime message is missed; skipped while the tab is hidden
    const refresh = window.setInterval(() => {
      if (!document.hidden) void loadTodayStudySessions();
    }, 60000);
    const onVisible = () => {
      if (document.hidden) { unsubscribe(); return; }
      subscribe();
      void loadTodayStudySessions();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      window.clearInterval(refresh);
      if (trailing !== undefined) window.clearTimeout(trailing);
      document.removeEventListener("visibilitychange", onVisible);
      unsubscribe();
    };
  }, [authReady]);

  // Re-render elapsed durations every second without writing to the database.
  useEffect(() => {
    // Read the clock after mount so server and client render the same initial state.
    setDailyNow(Date.now());

    const interval = window.setInterval(() => setDailyNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  // Load worldwide live activity and today's study sessions.
  useEffect(() => {
    if (!authReady || (selectedTab !== "World" && !focusLocked)) return;

    let cancelled = false;
    let firstLoad = true;
    // Older history and time zones almost never change, so they are fetched once per visit
    // instead of on every refresh (this is what keeps database traffic low).
    let legacyCache: WorldStudySession[] | null = null;
    const zoneCache: Record<string, string> = {};
    const zoneAsked = new Set<string>();
    const loadWorldSessions = async () => {
      if (firstLoad) setWorldLoading(true);
      setWorldError("");

      const DAY_MS = 24 * 60 * 60 * 1000;
      const windowStart = new Date(Date.now() - 3 * DAY_MS);
      const { data, error } = await supabase
        .from("global_study_sessions")
        .select("id, user_id, username, subject_name, started_at, ended_at, last_heartbeat_at")
        // only sessions from the last 3 days or still open, never the whole table
        .or(`ended_at.is.null,ended_at.gte.${windowStart.toISOString()}`)
        .order("started_at", { ascending: false })
        .limit(500);

      if (cancelled) return;
      if (error) {
        console.error("Could not load World study activity:", error);
        setWorldError("World activity needs the database setup below. Please run the SQL migration.");
        setWorldLoading(false);
        return;
      }

      // Every student's "today" and "yesterday" are in their own time zone, which can be
      // up to a day away from this device, so keep the last 3 days and let World split them.

      // global_study_sessions was introduced after the original timer.
      // Recover this user's earlier sessions from the existing group study log
      // so yesterday is not blank for sessions recorded before global tracking.
      const { data: authData } = await supabase.auth.getSession();
      let legacyRows: WorldStudySession[] = legacyCache ?? [];

      if (legacyCache === null && authData.session?.user && !cancelled) {
        const authUserId = authData.session.user.id;
        const [{ data: oldSessions, error: oldSessionsError }, { data: profile }] = await Promise.all([
          supabase
            .from("study_sessions")
            .select("id, user_id, started_at, ended_at")
            .eq("user_id", authUserId)
            .gte("started_at", windowStart.toISOString())
            .lt("started_at", new Date(Date.now() + 2 * DAY_MS).toISOString())
            .order("started_at", { ascending: false })
            .limit(500),
          supabase
            .from("profiles")
            .select("username")
            .eq("id", authUserId)
            .maybeSingle()
        ]);

        if (oldSessionsError) {
          console.warn("Could not load legacy study history:", oldSessionsError);
        } else {
          const username = profile?.username || "student";
          const seen = new Set<string>();
          legacyRows = (oldSessions ?? []).filter(row => {
            const key = `${row.user_id}:${row.started_at}:${row.ended_at ?? "active"}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          }).map(row => ({
            id: `legacy-${row.id}`,
            user_id: row.user_id,
            username,
            subject_name: "Study session",
            started_at: row.started_at,
            ended_at: row.ended_at,
          }));
        }
        legacyCache = legacyRows;
      }

      if (cancelled) return;
      const globalRows = (data ?? []) as WorldStudySession[];
      const combined = [...globalRows, ...legacyRows];
      const unique = new Map<string, WorldStudySession>();
      combined.forEach(session => {
        const key = `${session.user_id}:${session.started_at}:${session.ended_at ?? "active"}`;
        if (!unique.has(key)) unique.set(key, session);
      });

      const kept = Array.from(unique.values()).filter(session => {
        const started = new Date(session.started_at).getTime();
        return session.ended_at === null || started >= windowStart.getTime();
      });
      setWorldSessions(kept);
      firstLoad = false;
      setWorldLoading(false);

      // Time zones of the students shown. If the profile column is missing or unreadable,
      // everyone simply falls back to the viewer's zone.
      // Only students not asked about yet are fetched.
      const userIds = Array.from(new Set(kept.map(session => session.user_id))).filter(id => !zoneAsked.has(id));
      if (userIds.length) {
        const { data: zoneRows, error: zoneError } = await supabase
          .from("profiles").select("id, timezone").in("id", userIds);
        if (!cancelled && !zoneError) {
          userIds.forEach(id => zoneAsked.add(id));
          (zoneRows ?? []).forEach(row => { if (typeof row.timezone === "string" && row.timezone) zoneCache[row.id] = row.timezone; });
          setWorldTimezones({ ...zoneCache });
        }
      }
    };

    void loadWorldSessions();
    // No realtime subscription here: with many students every heartbeat would be pushed to
    // every open World tab. A 30 s refresh (paused while the tab is hidden) is plenty.
    const panelOnly = selectedTab !== "World"; // the focus-mode side panel, not the World tab
    let lastActive = Date.now();
    let tick = 0;
    const touch = () => {
      const wasIdle = Date.now() - lastActive > 5 * 60_000;
      lastActive = Date.now();
      if (panelOnly && wasIdle && !document.hidden) void loadWorldSessions();
    };
    const activityEvents = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"];
    if (panelOnly) activityEvents.forEach(name => window.addEventListener(name, touch, { passive: true }));

    const refresh = window.setInterval(() => {
      if (document.hidden) return;
      if (panelOnly) {
        tick += 1;
        if (tick % 3 !== 0 || Date.now() - lastActive > 5 * 60_000) return;
      }
      void loadWorldSessions();
    }, 60000);
    const onVisible = () => { if (!document.hidden) void loadWorldSessions(); };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      window.clearInterval(refresh);
      document.removeEventListener("visibilitychange", onVisible);
      activityEvents.forEach(name => window.removeEventListener(name, touch));
    };
  }, [selectedTab, authReady, focusLocked]);

  // Study timer
  // Browsers slow timers down in background tabs (to once a minute after a few minutes, or not at all
  // when the tab is put to sleep). So the timer adds the real time that passed since the last tick,
  // instead of adding "1" per tick, and it catches up the moment you come back to the tab.
  useEffect(() => {
    if (activeSubject === null) return;

    let last = Date.now();
    let carry = 0;
    const SLEEP_GAP = 10 * 60 * 1000; // a longer silence means the computer slept: do not count it

    const tick = () => {
      const now = Date.now();
      const gap = now - last;
      last = now;
      carry += gap > SLEEP_GAP ? 1000 : Math.max(0, gap);
      const add = Math.floor(carry / 1000);
      if (!add) return;
      carry -= add * 1000;
      setSubjects(current =>
        current.map(subject =>
          subject.id === activeSubject
            ? { ...subject, seconds: subject.seconds + add }
            : subject
        )
      );
    };

    const interval = setInterval(tick, 1000);
    const wake = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", tick);
    };
  }, [activeSubject]);

  const totalSeconds = subjects.reduce((sum, s) => sum + s.seconds, 0);

    // dailyNow is 0 until the page has mounted (no Date.now() while rendering)
  const dayBounds = dailyNow ? zonedDayBounds(dailyNow, myTimezone) : null;
  const dailySubjectSeconds = todayStudySessions.reduce((totals, session) => {
    const seconds = dayBounds
      ? Math.floor(overlapMs(session, dayBounds.start, dayBounds.end, dailyNow) / 1000)
      : 0;
    const key = (session.subject_name || "Study session").trim().toLowerCase();
    totals[key] = (totals[key] || 0) + seconds;
    return totals;
  }, {} as Record<string, number>);
  const dailyTotalSeconds = Object.values(dailySubjectSeconds).reduce((sum, seconds) => sum + seconds, 0);
  const dailySecondsForSubject = (name: string) => dailySubjectSeconds[name.trim().toLowerCase()] || 0;

  // SHARE STUDY CARD
  function buildShareCanvas(theme: ShareThemeId = shareTheme) {
    return drawShareCard({
      username: profileUsername || "student",
      subjects: subjects.map(s => ({ ...s, seconds: dailySecondsForSubject(s.name) })),
      theme,
      siteLabel: "tapasya",
    });
  }

  async function getShareBlob(): Promise<Blob | null> {
    const canvas = buildShareCanvas();
    if (!canvas) return null;
    return new Promise(resolve => canvas.toBlob(blob => resolve(blob), "image/png"));
  }

  function downloadBlob(blob: Blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "tapasya-study-card.png";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function changeShareTheme(theme: ShareThemeId) {
    setShareTheme(theme);
    const canvas = buildShareCanvas(theme);
    if (canvas) setShareImage(canvas.toDataURL("image/png"));
  }

  async function handleShareCard() {
    if (shareBusy) return;
    setShareBusy(true);

    try {
      const blob = await getShareBlob();
      if (!blob) return;

      const file = new File([blob], "tapasya-study-card.png", { type: "image/png" });

      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "My Tapasya study card",
          text: `I studied ${formatTime(dailyTotalSeconds)} on Tapasya!`,
        });
      } else {
        downloadBlob(blob);
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        console.error("Could not share study card:", error);
      }
    } finally {
      setShareBusy(false);
    }
  }

  async function handleDownloadCard() {
    const blob = await getShareBlob();
    if (blob) downloadBlob(blob);
  }

  // SUBJECT MANAGEMENT
  function openAddSubject() {
    setEditingSubjectId(null);
    setSubjectName("");
    setSubjectColor(COLORS[0]);
    setTarget("2");
    setSubjectModal(true);
  }

  function openEditSubject(subject: Subject) {
    setEditingSubjectId(subject.id);
    setSubjectName(subject.name);
    setSubjectColor(subject.color);
    setTarget(String(subject.targetHours ?? 0));
    setMenuId(null);
    setSubjectModal(true);
  }

  function saveSubject() {
    const clean = subjectName.trim();
    const hours = Number(target);

    if (!clean || !Number.isFinite(hours) || hours < 0 || hours > 24) return;

    if (editingSubjectId !== null) {
      const oldName = subjects.find(s => s.id === editingSubjectId)?.name;

      setSubjects(current => current.map(s =>
        s.id === editingSubjectId
          ? { ...s, name: clean, color: subjectColor, targetHours: hours }
          : s
      ));

      if (oldName && oldName !== clean) {
        setTasks(current => current.map(t =>
          t.subject === oldName ? { ...t, subject: clean } : t
        ));
      }
    } else {
      setSubjects(current => [...current, {
        id: Date.now(),
        name: clean,
        color: subjectColor,
        seconds: 0,
        targetHours: hours,
      }]);
    }

    setSubjectModal(false);
  }

  function deleteSubject(id: number) {
    if (!window.confirm("Delete this subject and its recorded study time?")) return;

    const subject = subjects.find(s => s.id === id);
    setSubjects(current => current.filter(s => s.id !== id));

    if (activeSubject === id) {
      stopActiveStudySession();
    }

    if (subject) {
      setTasks(current => current.map(t =>
        t.subject === subject.name ? { ...t, subject: "" } : t
      ));
    }

    setMenuId(null);
  }

  function moveSubject(index: number, direction: -1 | 1) {
    const next = index + direction;
    if (next < 0 || next >= subjects.length) return;

    setSubjects(current => {
      const updated = [...current];
      [updated[index], updated[next]] = [updated[next], updated[index]];
      return updated;
    });

    setMenuId(null);
  }

  // TASK MANAGEMENT
  function openAddTask(subject: string, date?: string) {
    setEditingTaskId(null);
    setTaskTitle("");
    setTaskSubject(subject);
    setTaskDate(date || selectedDate || todayKey);
    setTaskModal(true);
  }

  function openEditTask(task: Task) {
    setEditingTaskId(task.id);
    setTaskTitle(task.title);
    setTaskSubject(task.subject);
    setTaskDate(task.deadline);
    setTaskModal(true);
  }

  function saveTask() {
    const clean = taskTitle.trim();
    if (!clean || !taskDate) return;

    if (editingTaskId !== null) {
      setTasks(current => current.map(t =>
        t.id === editingTaskId
          ? { ...t, title: clean, subject: taskSubject, deadline: taskDate }
          : t
      ));
    } else {
      setTasks(current => [{
        id: Date.now(),
        title: clean,
        subject: taskSubject,
        deadline: taskDate,
        completed: false,
      }, ...current]);
    }

    setTaskModal(false);
  }

  function toggleTask(id: number) {
    setTasks(current => current.map(t =>
      t.id === id ? { ...t, completed: !t.completed } : t
    ));
  }

  function deleteTask(id: number) {
    setTasks(current => current.filter(t => t.id !== id));
  }

  // WEEKLY PLANNER
  function changeWeek(direction: number) {
    if (!week.length) return;

    const next = new Date(week[0]);
    next.setDate(next.getDate() + direction * 7);

    const newWeek = getWeek(next);
    setWeek(newWeek);
    setSelectedDate(dateKey(newWeek[0]));
  }

  function goToToday() {
    const now = new Date();
    setWeek(getWeek(now));
    setSelectedDate(dateKey(now));
  }

  // CALENDAR
  function changeCalendarMonth(direction: number) {
    if (!calendarStart) return;

    setCalendarStart(new Date(
      calendarStart.getFullYear(),
      calendarStart.getMonth() + direction,
      1
    ));
  }

  function goToCalendarToday() {
    const now = new Date();
    setCalendarStart(new Date(now.getFullYear(), now.getMonth(), 1));
    setCalendarSelectedDate(dateKey(now));
  }

  function openCalendarDate(key: string) {
    setCalendarSelectedDate(key);
    setTaskDate(key);
    setCalendarModal(true);
  }

  const calendarMonths = calendarStart
    ? [
        new Date(calendarStart.getFullYear(), calendarStart.getMonth(), 1),
        new Date(calendarStart.getFullYear(), calendarStart.getMonth() + 1, 1),
      ]
    : [];


    if (!authReady || !subjectsLoaded) {
    const dark = appTheme === "dark";

    return (
      <main
        role="status"
        aria-label="Loading Tapasya"
        className="flex min-h-screen flex-col items-center justify-center gap-5"
        style={{ backgroundColor: dark ? "#111111" : "#f5f5f4" }}
      >
        <p
          className="loader-logo text-[30px] font-semibold tracking-[-0.04em]"
          style={{ color: dark ? "#e5e5e5" : "#242424" }}
        >
          Tapasya<span className="text-[#FF7628]">.study</span>
        </p>

        <div
          className="h-[3px] w-[120px] overflow-hidden rounded-full"
          style={{ backgroundColor: dark ? "#2a2a2a" : "#FFE4D1" }}
        >
          <div className="loader-bar h-full w-[45%] rounded-full bg-[#FF7628]" />
        </div>

        <style>{`
          .loader-logo { animation: loader-fade .6s ease-out both; }
          .loader-bar { animation: loader-slide 1.2s ease-in-out infinite; }

          @keyframes loader-fade {
            from { opacity: 0; transform: translateY(8px); }
            to   { opacity: 1; transform: translateY(0); }
          }

          @keyframes loader-slide {
            from { transform: translateX(-100%); }
            to   { transform: translateX(230%); }
          }

          @media (prefers-reduced-motion: reduce) {
            .loader-logo { animation: none; }
            .loader-bar { animation-duration: 3s; }
          }
        `}</style>
      </main>
    );
  }

  return (
    <main
      data-theme={appTheme}
      data-background={backgroundEnabled ? "on" : "off"}
      className="tapasya-theme min-h-screen bg-transparent text-[#d0d0d0]"
      onClick={() => {
        if (menuId !== null) setMenuId(null);
        if (profileMenuOpen) setProfileMenuOpen(false);
      }}
    >
      <style>{`
        .tapasya-theme { background:#111111 !important; background-image:none !important; color-scheme:dark; }
        .tapasya-theme[data-theme="light"][data-background="off"] { background:#f5f5f4 !important; color-scheme:light; }
        .tapasya-theme[data-background="on"] {
          background-color:transparent !important;
          background-image:linear-gradient(rgba(5, 10, 15, 0.40), rgba(5, 10, 15, 0.50)), url("/study-bg.jpg") !important;
          background-size:cover !important; background-position:center !important;
          background-repeat:no-repeat !important; background-attachment:fixed !important;
        }
        .tapasya-theme header { background: rgba(17,17,17,.68) !important; backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px); border-bottom: 1px solid rgba(255,255,255,.08); }
        .tapasya-theme [class~="bg-[#151515]"], .tapasya-theme [class~="bg-[#191919]"], .tapasya-theme [class~="bg-[#1a1a1a]"], .tapasya-theme [class~="bg-[#1b1b1b]"], .tapasya-theme [class~="bg-[#1c1c1c]"], .tapasya-theme [class~="bg-[#1d1d1d]"], .tapasya-theme [class~="bg-[#202020]"], .tapasya-theme [class~="bg-[#222222]"], .tapasya-theme [class~="bg-[#242424]"], .tapasya-theme [class~="bg-[#252525]"], .tapasya-theme [class~="bg-[#262626]"], .tapasya-theme [class~="bg-[#292929]"], .tapasya-theme [class~="bg-[#303030]"], .tapasya-theme [class~="bg-[#333333]"] { background-color: rgba(255,255,255,.055) !important; backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); }
        .tapasya-theme [class*="border-[#"] { border-color: rgba(255,255,255,.11) !important; }
        .tapasya-theme section, .tapasya-theme article { border: 1px solid rgba(255,255,255,.09); box-shadow: 0 8px 32px rgba(0,0,0,.16); }
        .tapasya-theme button { transition: background-color .2s ease, border-color .2s ease, transform .2s ease; }
      `}</style>
      {/* BRAND + NAVIGATION */}
      <header className="sticky top-0 z-30 border-b border-[#242424] bg-[#111111]">
        {/* Row 1: logo */}
        <div className="mx-auto flex h-[56px] w-full max-w-[1440px] items-center px-4 sm:px-8">
          <span className="text-[26px] font-semibold tracking-[-0.04em] text-[#e5e5e5]">
            Tapasya<span className="text-[#FF7628]">.study</span>
          </span>
        </div>

        {/* Row 2: navigation */}
        <div className="mx-auto flex h-[52px] w-full max-w-[1440px] items-stretch justify-between gap-4 px-4 sm:px-8">
          <div className="flex items-stretch gap-1 overflow-x-auto [scrollbar-width:none]">
            {[
              { name: "Timer", icon: Timer },
              { name: "To-Do", icon: CheckSquare },
              { name: "Calendar", icon: CalendarDays },
              { name: "Groups", icon: Users },
              { name: "World", icon: Globe2 },
            ].filter(tab => !focusLocked || tab.name === "Timer").map(({ name, icon: Icon }) => {
              const active = selectedTab === name;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => setSelectedTab(name)}
                  aria-current={active ? "page" : undefined}
                  className={`nav-tab relative flex shrink-0 items-center gap-2 px-4 text-[14px] font-medium transition-colors ${
                    active ? "" : "text-[#888888] hover:text-white"
                  }`}
                >
                  <Icon size={16} />
                  {name}
                  {active && (
                    <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-[#FF7628]" />
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="relative shrink-0">
              <button type="button" onClick={event => { event.stopPropagation(); setHeaderMenuOpen(open => !open); }} aria-label="Open navigation menu" aria-expanded={headerMenuOpen} className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#303030] bg-[#191919] text-[#cfcfcf] hover:bg-[#242424] hover:text-white">
                <Menu size={19} />
              </button>
              {headerMenuOpen && (
                <div onClick={event => event.stopPropagation()} className="absolute right-0 top-11 z-50 w-[230px] overflow-hidden rounded-xl border border-[#353535] bg-[#1c1c1c] p-2 shadow-[0_16px_50px_rgba(0,0,0,0.55)]">
                  <button type="button" onClick={toggleFocusMode} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-[#d0d0d0] hover:bg-[#292929]"><Timer size={16} className="text-[#FF7628]"/>Focus mode: {focusMode ? "On" : "Off"}</button>
                  <button type="button" disabled={focusLocked} title={focusLocked ? "Pause the timer to open this" : undefined} onClick={() => { setSelectedTab("Community"); setHeaderMenuOpen(false); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-[#d0d0d0] hover:bg-[#292929]"><MessageSquare size={16} className="text-[#FF7628]"/>Community</button>
                  <button type="button" disabled={focusLocked} title={focusLocked ? "Pause the timer to open this" : undefined} onClick={() => { setSelectedTab("Analysis"); setHeaderMenuOpen(false); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-[#d0d0d0] hover:bg-[#292929]"><BarChart3 size={16} className="text-[#FF7628]"/>Analysis</button>
                </div>
              )}
            </div>
            <div className="relative shrink-0">
              <button type="button" onClick={event => { event.stopPropagation(); setProfileMenuOpen(open => !open); }} aria-label="Open profile menu" aria-expanded={profileMenuOpen} className="flex h-9 items-center gap-2 rounded-full border border-[#303030] bg-[#191919] px-2.5 text-[#cfcfcf] transition hover:border-[#505050] hover:bg-[#242424]">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#303030] text-[#FF7628]"><UserRound size={14} /></span>
                <span className="hidden max-w-[110px] truncate text-[11px] font-medium sm:block">{profileUsername ? `@${profileUsername}` : "Profile"}</span>
                <ChevronDown size={13} className={`text-[#888888] transition-transform ${profileMenuOpen ? "rotate-180" : ""}`} />
              </button>
              {profileMenuOpen && (
                <div onClick={event => event.stopPropagation()} className="absolute right-0 top-11 z-50 w-[250px] overflow-hidden rounded-xl border border-[#353535] bg-[#1c1c1c] shadow-[0_16px_50px_rgba(0,0,0,0.55)]">
                  <div className="border-b border-[#303030] px-4 py-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#30251f] text-[#FF7628]"><UserRound size={19} /></span>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-white">{profileUsername ? `@${profileUsername}` : "Your profile"}</p>
                        <p className="mt-0.5 truncate text-[11px] text-[#888888]">{profileEmail || "Tapasya account"}</p>
                      </div>
                    </div>
                  </div>
                  <div className="px-2 py-2">
  <button
    type="button"
    onClick={() => { setProfileMenuOpen(false); window.location.assign("/profile/edit"); }}
    className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-[12px] text-[#d0d0d0] hover:bg-[#292929]"
  >
    <Pencil size={15} className="text-[#FF7628]" />
    <span className="flex-1 text-left">Edit profile</span>
  </button>
  <button
    type="button"
    role="switch"
    aria-checked={appTheme === "dark"}
    onClick={() => {
      if (appTheme === "dark") setBackgroundEnabled(false);
      setAppTheme(appTheme === "dark" ? "light" : "dark");
    }}
    className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-[12px] text-[#d0d0d0] hover:bg-[#292929]"
  >
    {appTheme === "dark"
      ? <Moon size={15} className="text-[#FF7628]" />
      : <Sun size={15} className="text-[#FF7628]" />}
    <span className="flex-1 text-left">Dark mode</span>
    <span
      className="flex h-5 w-9 items-center rounded-full p-0.5 transition-colors"
      style={{ backgroundColor: appTheme === "dark" ? "#FF7628" : "#d4d4d4" }}
    >
      <span
        className="h-4 w-4 rounded-full shadow transition-transform"
        style={{
          backgroundColor: "#ffffff",
          transform: appTheme === "dark" ? "translateX(16px)" : "translateX(0)",
        }}
      />
    </span>
  </button>

  {appTheme === "dark" && (
    <button
      type="button"
      aria-pressed={backgroundEnabled}
      onClick={() => setBackgroundEnabled(value => !value)}
      className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-[12px] text-[#d0d0d0] hover:bg-[#292929]"
    >
      <ImageIcon size={15} className="text-[#FF7628]" />
      <span className="flex-1 text-left">Background</span>
      <span className="text-[#888888]">{backgroundEnabled ? "On" : "Off"}</span>
    </button>
  )}
</div>
                  <button type="button" onClick={handleLogout} disabled={loggingOut} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[12px] text-[#ff7777] transition hover:bg-[#2b2020] disabled:cursor-wait disabled:opacity-60"><LogOut size={15} />{loggingOut ? "Logging out..." : "Log out"}</button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {breakDialog && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 px-4 py-6 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="break-dialog-title" className="w-full max-w-[440px] rounded-2xl border border-[#343434] bg-[#171717] p-5 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#FF7628]">Tapasya · Break tracking</p>
                <h2 id="break-dialog-title" className="mt-2 text-lg font-semibold text-white">
                  {breakDialog.mode === "recovery" ? "What happened during your last session?" : "Why are you taking a break?"}
                </h2>
                <p className="mt-1 text-xs leading-5 text-[#929292]">This helps build more useful study and break insights. Your answer is used for your personal activity analytics.</p>
              </div>
              {breakDialog.mode === "recovery" && (
                <button type="button" onClick={() => setBreakDialog(null)} aria-label="Skip for now" className="rounded-lg p-1 text-[#888] hover:bg-[#292929] hover:text-white"><X size={18} /></button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                ["☕", "Short break"], ["🚻", "Washroom"], ["🍽️", "Food / Meal"],
                ["😴", "Sleep / Rest"], ["📱", "Phone / Social media"], ["🚶", "Walking"],
                ["🧠", "Mental refresh"], ["📚", "Subject completed"],
                ["🏠", "Personal work"], ["❓", "Other"],
              ].map(([emoji, label]) => (
                <button key={label} type="button" onClick={() => { setSelectedBreakReason(label); if (label !== "Other") setBreakOtherText(""); }} aria-pressed={selectedBreakReason === label}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-3 text-left text-xs transition ${selectedBreakReason === label ? "border-[#FF7628] bg-[#FF7628]/10 text-[#ffad7a]" : "border-[#333] bg-[#202020] text-[#d0d0d0] hover:border-[#555]"}`}>
                  <span className="text-base">{emoji}</span><span>{label}</span>
                </button>
              ))}
            </div>
            {selectedBreakReason === "Other" && (
              <input value={breakOtherText} onChange={event => setBreakOtherText(event.target.value)} maxLength={80} placeholder="Tell us briefly" className="mt-3 h-10 w-full rounded-lg border border-[#383838] bg-[#101010] px-3 text-sm text-white outline-none focus:border-[#FF7628]" />
            )}
            <button type="button" onClick={() => void saveBreakReason()} disabled={breakSaving || (selectedBreakReason === "Other" && !breakOtherText.trim())}
              className="mt-4 flex h-11 w-full items-center justify-center rounded-xl bg-[#FF7628] text-sm font-semibold text-black transition hover:bg-[#ff8b49] disabled:cursor-wait disabled:opacity-60">
              {breakSaving ? "Saving..." : breakDialog.mode === "logout" ? "Save & log out" : "Save reason"}
            </button>
            {breakDialog.mode === "recovery" && <button type="button" onClick={() => setBreakDialog(null)} className="mt-2 h-9 w-full text-xs text-[#888] hover:text-white">Skip for now</button>}
          </section>
        </div>
      )}

      {recoveryOffer && (() => {
        const max = Math.min(recoveryOffer.gapMinutes, 180);
        const choices = [...[15, 30, 60, 120, 180].filter(minutes => minutes < max), max];
        const label = (minutes: number) =>
          minutes >= 60 ? `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ""}` : `${minutes} min`;
        return (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 px-4 py-6 backdrop-blur-sm">
            <section role="dialog" aria-modal="true" aria-labelledby="recovery-title" className="w-full max-w-[440px] rounded-2xl border border-[#343434] bg-[#171717] p-5 shadow-2xl">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#FF7628]">Tapasya · Timer</p>
              <h2 id="recovery-title" className="mt-2 text-lg font-semibold text-white">Were you still studying?</h2>
              <p className="mt-2 text-xs leading-5 text-[#929292]">
                Your {recoveryOffer.subject} timer stopped about {label(recoveryOffer.gapMinutes)} ago because Tapasya lost contact
                (the tab may have been asleep). If you kept studying, you can add that time back. Only add time you really studied.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {choices.map(minutes => (
                  <button key={minutes} type="button" disabled={recoveryBusy} onClick={() => void addRecoveredTime(minutes)}
                    className="rounded-xl border border-[#FF7628] bg-[#FF7628]/10 px-4 py-2.5 text-xs font-semibold text-[#ffad7a] transition hover:bg-[#FF7628]/20 disabled:cursor-wait disabled:opacity-60">
                    {minutes === max && choices.length > 1 ? `Add all ${label(minutes)}` : `Add ${label(minutes)}`}
                  </button>
                ))}
              </div>
              {recoveryError && <p className="mt-3 text-xs text-[#ff8f8f]" role="alert">{recoveryError}</p>}
              <button type="button" disabled={recoveryBusy} onClick={declineRecovery} className="mt-4 h-9 w-full text-xs text-[#888] hover:text-white">
                No, I was away
              </button>
            </section>
          </div>
        );
      })()}

      {/* TIMER PAGE */}
      {selectedTab === "Timer" && timerNotice && (
        <p role="status" className="mx-auto mt-3 flex w-full max-w-[920px] items-start justify-between gap-3 rounded-lg border border-[#553626] bg-[#1c1713] px-4 py-3 text-[12px] text-[#ffad7a]">
          <span>{timerNotice}</span>
          <button type="button" onClick={() => setTimerNotice("")} aria-label="Dismiss" className="shrink-0 text-[#ffad7a]/70 hover:text-[#ffad7a]">✕</button>
        </p>
      )}
      {selectedTab === "Timer" && (
        <TimerView
          todayLabel={todayLabel}
          subjects={subjects}
          activeId={activeSubject}
          startedAt={activeSessionStartedAt}
          now={dailyNow}
          totalSeconds={dailyTotalSeconds}
          secondsFor={dailySecondsForSubject}
          onToggle={toggleSubjectTimer}
          onPause={stopActiveStudySession}
          onAdd={openAddSubject}
          onEdit={openEditSubject}
          onMove={moveSubject}
          onDelete={deleteSubject}
          onShare={() => { setShareOpen(true); changeShareTheme(shareTheme); }}
          dailyGoalHours={dailyGoalHours}
          onSetDailyGoal={saveDailyGoal}
          aside={focusMode ? (
            <>
              <div className="tm-aside-card">
                <FocusWorld
                  sessions={worldSessions}
                  loading={worldLoading}
                  error={worldError}
                  now={dailyNow}
                  myUsername={profileUsername}
                  timezones={worldTimezones}
                  myTimezone={myTimezone}
                  myStartedAt={activeSubject !== null ? activeSessionStartedAt : null}
                  mySubject={subjects.find(s => s.id === activeSubject)?.name ?? ""}
                />
              </div>
              <FocusTodos tasks={tasks} todayKey={todayKey} onToggle={toggleTask} onAdd={() => openAddTask("", todayKey)} />
            </>
          ) : undefined}
        >
          {!focusMode && (
            <LiveStudyRoom
              activeSubjectName={subjects.find(subject => subject.id === activeSubject)?.name ?? null}
              studyStartedAt={activeSessionStartedAt}
              onPause={stopActiveStudySession}
            />
          )}
        </TimerView>
      )}

      {(selectedTab === "To-Do" || selectedTab === "Calendar") && syncError && (
        <p role="alert" className="mx-4 mt-3 rounded-lg border border-red-500/40 px-3 py-2 text-[12px] text-red-500">
          {syncError}
        </p>
      )}

      {/* WEEKLY TO-DO PLANNER */}
      {selectedTab === "To-Do" && (
        <TodoPlanner
          subjects={subjects}
          tasks={tasks}
          week={week}
          selectedDate={selectedDate}
          todayKey={todayKey}
          onSelectDate={setSelectedDate}
          onChangeWeek={changeWeek}
          onToday={goToToday}
          onAddTask={openAddTask}
          onToggle={toggleTask}
          onEdit={openEditTask}
          onDelete={deleteTask}
        />
      )}

      {/* MONTHLY CALENDAR */}
      {selectedTab === "Calendar" && (
        <CalendarView
          subjects={subjects}
          tasks={tasks}
          month={calendarStart}
          selectedDate={calendarSelectedDate}
          todayKey={todayKey}
          onSelectDate={setCalendarSelectedDate}
          onChangeMonth={changeCalendarMonth}
          onToday={goToCalendarToday}
          onAddTask={date => openAddTask("", date)}
          onToggle={toggleTask}
          onEdit={openEditTask}
          onDelete={deleteTask}
        />
      )}

      {/* WORLD STUDY ACTIVITY */}
      {selectedTab === "World" && (
        <WorldView
          sessions={worldSessions}
          loading={worldLoading}
          error={worldError}
          now={dailyNow}
          myUsername={profileUsername}
          timezones={worldTimezones}
          myTimezone={myTimezone}
        />
      )}

      {/* PERSONAL ANALYSIS */}
      {selectedTab === "Analysis" && (() => {
        const now = new Date();
        const nowMs = now.getTime();
        const periodDays = analyticsDays(nowMs, analyticsRange, myTimezone);
        const periodStart = new Date(periodDays[0].start);
        // seconds of a session inside [from, to), using the same rules as Timer and World
        const secondsIn = (session: typeof analyticsSessions[number], from: number, to: number) =>
          Math.floor(overlapMs(session, from, to, nowMs) / 1000);
        const durationFor = (session: typeof analyticsSessions[number]) =>
          secondsIn(session, periodDays[0].start, nowMs);
        const validSessions = analyticsSessions.filter(session => new Date(session.started_at).getTime() <= now.getTime());
        const totalStudySeconds = validSessions.reduce((sum, session) => sum + durationFor(session), 0);
        const subjectTotals = validSessions.reduce((map, session) => {
          const name = session.subject_name || "Study session";
          map.set(name, (map.get(name) || 0) + durationFor(session));
          return map;
        }, new Map<string, number>());
        const subjectRows = Array.from(subjectTotals.entries()).sort((a, b) => b[1] - a[1]);
        const studyDays = periodDays.filter(day =>
          validSessions.some(session => secondsIn(session, day.start, day.end) > 0)).length;
        const tabEvents = appActivity.filter(event => {
          const at = new Date(event.at).getTime();
          return Number.isFinite(at) && at >= periodStart.getTime() && at <= now.getTime();
        });
        const tabCounts = tabEvents.reduce((map, event) => {
          map.set(event.tab, (map.get(event.tab) || 0) + 1);
          return map;
        }, new Map<string, number>());
        const tabRows = Array.from(tabCounts.entries()).sort((a, b) => b[1] - a[1]);
        const dailyRows = periodDays.map(day => {
          const seconds = validSessions.reduce((sum, session) => sum + secondsIn(session, day.start, day.end), 0);
          // noon of that day is safely inside it, so the label never lands on a neighbouring date
          const label = new Date(day.start + 12 * 60 * 60 * 1000).toLocaleDateString("en-US", {
            weekday: "short", day: "numeric", timeZone: myTimezone || undefined,
          });
          return { key: String(day.start), label, seconds };
        });
        const maxDaily = Math.max(1, ...dailyRows.map(row => row.seconds));
        const orderedSessions = [...validSessions].sort((a, b) => new Date(a.started_at).getTime() - new Date(b.started_at).getTime());
        const breakGaps = orderedSessions.slice(1).map((session, index) => {
          const previous = orderedSessions[index];
          if (!previous.ended_at) return null;
          // a break only counts when it falls inside the chosen period
          const gapStart = new Date(previous.ended_at).getTime();
          const gapEnd = new Date(session.started_at).getTime();
          if (gapEnd <= periodDays[0].start) return null;
          const gap = gapEnd - gapStart;
          // a break that crosses midnight is fine; a gap over 12 h is a night, not a break
          if (gap <= 0 || gap > 12 * 60 * 60 * 1000) return null;
          return { seconds: Math.floor(gap / 1000), reason: previous.break_reason || "Reason not specified", start: previous.ended_at, end: session.started_at };
        }).filter((item): item is { seconds: number; reason: string; start: string; end: string } => item !== null);
        const estimatedBreakSeconds = breakGaps.reduce((sum, gap) => sum + gap.seconds, 0);
        const formatCompact = (seconds: number) => {
          const h = Math.floor(seconds / 3600);
          const m = Math.floor((seconds % 3600) / 60);
          return h > 0 ? `${h}h ${m}m` : `${m}m`;
        };
        const periodLabel = analyticsRange === "today" ? "Today" : analyticsRange === "7d" ? "Last 7 days" : "Last 30 days";

        return (
          <section className="mx-auto w-full max-w-[1180px] px-4 pb-14 pt-7 sm:px-6">
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#FF7628]">TAPASYA · PERSONAL INSIGHTS</p>
                <h1 className="mt-2 text-[26px] font-semibold tracking-tight text-[#eeeeee] sm:text-[32px]">Your day, in focus.</h1>
                <p className="mt-2 max-w-[560px] text-[12px] leading-6 text-[#858585]">A clear picture of your study sessions and how you move through Tapasya.</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex rounded-lg border border-[#303030] bg-[#151515] p-1">
                  {(["today", "7d", "30d"] as const).map(range => (
                    <button key={range} type="button" onClick={() => setAnalyticsRange(range)} aria-pressed={analyticsRange === range}
                      className={`rounded-md px-3 py-2 text-[11px] font-medium transition ${analyticsRange === range ? "bg-[#292929] text-white" : "text-[#858585] hover:text-white"}`}>
                      {range === "today" ? "Today" : range === "7d" ? "7 days" : "30 days"}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => setAnalyticsRefresh(value => value + 1)} title="Refresh analytics" className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#303030] bg-[#151515] text-[#999] hover:text-white"><RefreshCw size={14} /></button>
              </div>
            </div>

            {analyticsLoading ? (
              <div className="rounded-xl border border-[#292929] bg-[#151515] px-5 py-16 text-center text-[12px] text-[#888]">Preparing your insights…</div>
            ) : analyticsError ? (
              <div className="rounded-xl border border-[#553626] bg-[#1c1713] px-5 py-10 text-center">
                <p className="text-[13px] text-[#ffad7a]">{analyticsError}</p>
                <button type="button" onClick={() => setAnalyticsRefresh(value => value + 1)} className="mt-4 rounded-lg bg-[#FF7628] px-4 py-2 text-[11px] font-semibold text-black">Try again</button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {[
                    { label: "FOCUS TIME", value: formatCompact(totalStudySeconds), hint: `${validSessions.length} recorded sessions`, Icon: Clock3 },
                    { label: "SESSIONS", value: String(validSessions.length), hint: `${studyDays} ${studyDays === 1 ? "day" : "days"} with study`, Icon: Activity },
                    { label: "SUBJECTS", value: String(subjectRows.length), hint: subjectRows[0]?.[0] || "No subject data yet", Icon: BookOpen },
                    { label: "APP SECTION VISITS", value: String(tabEvents.length), hint: `${tabRows.length} different sections visited`, Icon: BarChart3 },
                  ].map(({ label, value, hint, Icon }) => (
                    <div key={label} className="rounded-xl border border-[#292929] bg-[#151515] p-4 sm:p-5">
                      <div className="flex items-center justify-between"><p className="text-[9px] font-semibold tracking-[0.16em] text-[#777]">{label}</p><Icon size={15} className="text-[#FF7628]" /></div>
                      <p className="mt-3 font-mono text-[25px] font-semibold tracking-tight text-white">{value}</p>
                      <p className="mt-1 truncate text-[10px] text-[#777]">{hint}</p>
                    </div>
                  ))}
                </div>

                <ExtensionActivity range={analyticsRange} refreshKey={analyticsRefresh} />

                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1.35fr_1fr]">
                  <div className="rounded-xl border border-[#292929] bg-[#151515] p-4 sm:p-5">
                    <div className="mb-5 flex items-center justify-between"><div><h2 className="text-[13px] font-semibold text-white">Study rhythm</h2><p className="mt-1 text-[10px] text-[#777]">{periodLabel} · recorded focus time</p></div><Activity size={16} className="text-[#FF7628]" /></div>
                    {totalStudySeconds === 0 ? <p className="py-10 text-center text-[11px] text-[#777]">No recorded study sessions in this period yet.</p> : (
                      <div className="flex h-[170px] items-end gap-1.5 overflow-x-auto pb-1">
                        {dailyRows.map(row => (
                          <div key={row.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                            <div className="flex h-[132px] w-full items-end justify-center"><div title={`${row.label}: ${formatCompact(row.seconds)}`} className="w-full max-w-[34px] rounded-t-md bg-[#FF7628] transition-all" style={{ height: `${row.seconds ? Math.max(4, row.seconds / maxDaily * 100) : 2}%`, opacity: row.seconds ? 1 : 0.18 }} /></div>
                            <span className="text-[9px] text-[#777]">{analyticsRange === "today" ? "Today" : row.label}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="rounded-xl border border-[#292929] bg-[#151515] p-4 sm:p-5">
                    <div className="mb-4 flex items-center justify-between"><div><h2 className="text-[13px] font-semibold text-white">Subject breakdown</h2><p className="mt-1 text-[10px] text-[#777]">Where your focus went</p></div><BookOpen size={16} className="text-[#FF7628]" /></div>
                    {subjectRows.length === 0 ? <p className="py-10 text-center text-[11px] text-[#777]">Subject insights will appear after a study session.</p> : (
                      <div className="space-y-4">{subjectRows.map(([name, seconds], index) => (
                        <div key={name}>
                          <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px]"><span className="truncate text-[#d8d8d8]">{name}</span><span className="shrink-0 font-mono text-[#aaa]">{formatCompact(seconds)}</span></div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-[#292929]"><div className="h-full rounded-full bg-[#FF7628]" style={{ width: `${Math.max(1, seconds / Math.max(1, totalStudySeconds) * 100)}%`, opacity: Math.max(0.45, 1 - index * 0.08) }} /></div>
                        </div>
                      ))}</div>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-[#292929] bg-[#151515] p-4 sm:p-5">
                    <div className="mb-4 flex items-center justify-between"><div><h2 className="text-[13px] font-semibold text-white">Tapasya sections</h2><p className="mt-1 text-[10px] text-[#777]">Times each in-app section was opened on this device</p></div><BarChart3 size={16} className="text-[#FF7628]" /></div>
                    {tabRows.length === 0 ? <p className="py-8 text-center text-[11px] text-[#777]">Your section visits will be counted from now on.</p> : (
                      <div className="space-y-3">{tabRows.map(([tab, count]) => (
                        <div key={tab} className="flex items-center justify-between rounded-lg bg-[#1d1d1d] px-3 py-2.5"><span className="text-[11px] text-[#d0d0d0]">{tab}</span><span className="font-mono text-[11px] text-[#FF9A5C]">{count} {count === 1 ? "visit" : "visits"}</span></div>
                      ))}</div>
                    )}
                    <p className="mt-3 text-[9px] leading-4 text-[#666]">Counts Timer, To-Do, Calendar, Groups, World and Analysis visits inside Tapasya—not browser tabs or other websites. Stored on this device.</p>
                  </div>

                  <div className="rounded-xl border border-[#292929] bg-[#151515] p-4 sm:p-5">
                    <div className="mb-4 flex items-center justify-between"><div><h2 className="text-[13px] font-semibold text-white">Breaks & recovery</h2><p className="mt-1 text-[10px] text-[#777]">Time between consecutive recorded sessions</p></div><Coffee size={16} className="text-[#FF7628]" /></div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-lg bg-[#1d1d1d] p-3"><p className="text-[9px] text-[#777]">ESTIMATED GAP TIME</p><p className="mt-2 font-mono text-[20px] text-white">{formatCompact(estimatedBreakSeconds)}</p></div>
                      <div className="rounded-lg bg-[#1d1d1d] p-3"><p className="text-[9px] text-[#777]">GAPS FOUND</p><p className="mt-2 font-mono text-[20px] text-white">{breakGaps.length}</p></div>
                    </div>
                    {breakGaps.length > 0 ? <div className="mt-3 space-y-2">
                      {breakGaps.slice(-4).reverse().map((gap, index) => (
                        <div key={`${gap.start}-${index}`} className="flex items-center justify-between gap-3 border-b border-[#292929] py-2 text-[10px]">
                          <div className="min-w-0"><p className="truncate text-[#d0d0d0]">{gap.reason}</p><p className="mt-0.5 text-[#666]">{new Date(gap.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} – {new Date(gap.end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p></div>
                          <span className="shrink-0 font-mono text-[#aaa]">{formatCompact(gap.seconds)}</span>
                        </div>
                      ))}
                    </div> : <p className="mt-4 py-4 text-center text-[10px] text-[#777]">Break gaps appear after you stop a session and start another. Gap time is an estimate, not a verified break timer.</p>}
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-[#292929] bg-[#151515] p-4 sm:p-5">
                  <div className="mb-4 flex items-center justify-between"><div><h2 className="text-[13px] font-semibold text-white">Recent focus sessions</h2><p className="mt-1 text-[10px] text-[#777]">Your recorded sessions in {periodLabel.toLowerCase()}</p></div><Clock3 size={16} className="text-[#FF7628]" /></div>
                  {validSessions.length === 0 ? <p className="py-8 text-center text-[11px] text-[#777]">No sessions recorded in this period.</p> : (
                    <div className="divide-y divide-[#292929]">{[...validSessions].reverse().slice(0, 12).map(session => (
                      <div key={session.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0"><p className="truncate text-[11px] font-medium text-[#ddd]">{session.subject_name || "Study session"}</p><p className="mt-1 text-[9px] text-[#777]">{new Date(session.started_at).toLocaleDateString()} · {new Date(session.started_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}{session.ended_at ? ` – ${new Date(session.ended_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : " · In progress"}</p></div>
                        <span className="shrink-0 font-mono text-[11px] text-[#FF9A5C]">{formatCompact(durationFor(session))}</span>
                      </div>
                    ))}</div>
                  )}
                </div>
              </>
            )}
          </section>
        );
      })()}

      {/* GROUPS */}
      {selectedTab === "Groups" && <GroupsPanel />}

      {/* COMMUNITY */}
      {selectedTab === "Community" && <CommunityPanel />}

      {/* SHARE STUDY CARD MODAL */}
      {shareOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 py-4"
          onClick={() => setShareOpen(false)}
        >
          <div
            onClick={event => event.stopPropagation()}
            className="max-h-[94vh] w-full max-w-[380px] overflow-y-auto rounded-xl border border-[#383838] bg-[#1d1d1d] p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-[14px] font-semibold text-white">Share your study card</h2>
                <p className="mt-0.5 text-[10px] text-[#777777]">Perfect for Instagram, Snapchat & WhatsApp stories</p>
              </div>
              <button onClick={() => setShareOpen(false)} className="text-[#888888] hover:text-white">
                <X size={17} />
              </button>
            </div>

            <div className="overflow-hidden rounded-lg border border-[#2b2b2b] bg-[#111111]">
              {shareImage ? (
                <img
                  src={shareImage}
                  alt="Your Tapasya study card"
                  className="mx-auto max-h-[56vh] w-auto"
                />
              ) : (
                <div className="flex h-[300px] items-center justify-center text-[11px] text-[#777777]">
                  Creating your card…
                </div>
              )}
            </div>

            <div className="mt-3 flex items-center justify-center gap-2">
              {SHARE_THEMES.map(theme => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => changeShareTheme(theme.id)}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition ${
                    shareTheme === theme.id
                      ? "border-white/70 bg-[#292929] text-white"
                      : "border-[#383838] text-[#999999] hover:border-[#555555] hover:text-white"
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ background: `linear-gradient(135deg, ${theme.accent}, ${theme.accent2})` }}
                  />
                  {theme.label}
                </button>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                onClick={handleShareCard}
                disabled={shareBusy || !shareImage}
                className="flex items-center justify-center gap-2 rounded bg-[#FF7628] py-2.5 text-[12px] font-medium text-white hover:bg-[#c56a30] disabled:opacity-40"
              >
                <Share2 size={14} /> {shareBusy ? "Sharing…" : "Share"}
              </button>
              <button
                onClick={handleDownloadCard}
                disabled={!shareImage}
                className="flex items-center justify-center gap-2 rounded border border-[#383838] py-2.5 text-[12px] font-medium text-[#d0d0d0] hover:bg-[#292929] disabled:opacity-40"
              >
                <Download size={14} /> Download
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUBJECT MODAL */}
      {subjectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <div className="w-full max-w-[360px] rounded-lg border border-[#383838] bg-[#202020] p-5 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-[14px] font-medium text-white">
                {editingSubjectId === null ? "Add subject" : "Edit subject"}
              </h2>
              <button onClick={() => setSubjectModal(false)} className="text-[#888888] hover:text-white">
                <X size={17} />
              </button>
            </div>

            <label className="mb-2 block text-[11px] text-[#999999]">SUBJECT NAME</label>
            <input
              autoFocus
              value={subjectName}
              onChange={e => setSubjectName(e.target.value)}
              maxLength={30}
              placeholder="Subject name"
              className="mb-5 w-full rounded border border-[#3a3a3a] bg-[#151515] px-3 py-2.5 text-[13px] text-white outline-none focus:border-[#FF7628]"
            />

            <label className="mb-3 block text-[11px] text-[#999999]">SUBJECT COLOR</label>
            <div className="mb-5 flex flex-wrap gap-3">
              {COLORS.map(c => (
                <button
                  key={c}
                  onClick={() => setSubjectColor(c)}
                  className={`h-6 w-6 rounded-full ${subjectColor === c ? "ring-2 ring-white ring-offset-2 ring-offset-[#202020]" : ""}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>

            <label className="mb-2 block text-[11px] text-[#999999]">DAILY TARGET (HOURS)</label>
            <input
              type="number"
              min="0"
              max="24"
              step="0.5"
              value={target}
              onChange={e => setTarget(e.target.value)}
              className="mb-6 w-full rounded border border-[#3a3a3a] bg-[#151515] px-3 py-2.5 text-[13px] text-white outline-none focus:border-[#FF7628]"
            />

            <button
              onClick={saveSubject}
              disabled={!subjectName.trim() || !Number.isFinite(Number(target)) || Number(target) < 0 || Number(target) > 24}
              className="w-full rounded bg-[#FF7628] py-2.5 text-[12px] font-medium text-white hover:bg-[#c56a30] disabled:opacity-40"
            >
              Save
            </button>
          </div>
        </div>
      )}

      {/* TASK MODAL */}
      {taskModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <div className="w-full max-w-[360px] rounded-lg border border-[#383838] bg-[#202020] p-5 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-[14px] font-medium text-white">
                {editingTaskId === null ? "Add task" : "Edit task"}
              </h2>
              <button onClick={() => setTaskModal(false)} className="text-[#888888] hover:text-white">
                <X size={17} />
              </button>
            </div>

            <label className="mb-2 block text-[11px] text-[#999999]">TASK</label>
            <input
              autoFocus
              value={taskTitle}
              onChange={e => setTaskTitle(e.target.value)}
              onKeyDown={e => e.key === "Enter" && saveTask()}
              maxLength={100}
              placeholder="What do you need to do?"
              className="mb-5 w-full rounded border border-[#3a3a3a] bg-[#151515] px-3 py-2.5 text-[13px] text-white outline-none focus:border-[#FF7628]"
            />

            <label className="mb-2 block text-[11px] text-[#999999]">SUBJECT</label>
            <select
              value={taskSubject}
              onChange={e => setTaskSubject(e.target.value)}
              className="mb-5 w-full rounded border border-[#3a3a3a] bg-[#151515] px-3 py-2.5 text-[13px] text-white outline-none focus:border-[#FF7628]"
            >
              <option value="">No subject</option>
              {subjects.map(s => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>

            <label className="mb-2 block text-[11px] text-[#999999]">DATE</label>
            <input
              type="date"
              value={taskDate}
              onChange={e => setTaskDate(e.target.value)}
              className="mb-6 w-full rounded border border-[#3a3a3a] bg-[#151515] px-3 py-2.5 text-[13px] text-white outline-none focus:border-[#FF7628]"
            />

            <button
              onClick={saveTask}
              disabled={!taskTitle.trim() || !taskDate}
              className="w-full rounded bg-[#FF7628] py-2.5 text-[12px] font-medium text-white hover:bg-[#c56a30] disabled:opacity-40"
            >
              Save task
            </button>
          </div>
        </div>
      )}

      {/* CALENDAR DATE MODAL */}
      {calendarModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <div className="w-full max-w-[390px] rounded-lg border border-[#383838] bg-[#202020] p-5 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-[14px] font-medium text-white">
                  {calendarSelectedDate
                    ? parseDate(calendarSelectedDate).toLocaleDateString("en-US", {
                        weekday: "long",
                        month: "long",
                        day: "numeric",
                      })
                    : "Selected date"}
                </h2>
                <p className="mt-1 text-[11px] text-[#777777]">
                  Tasks scheduled for this day
                </p>
              </div>
              <button onClick={() => setCalendarModal(false)} className="text-[#888888] hover:text-white">
                <X size={17} />
              </button>
            </div>

            <div className="mb-5 max-h-[240px] space-y-2 overflow-y-auto">
              {tasks.filter(t => t.deadline === calendarSelectedDate).map(task => {
                const subject = subjects.find(s => s.name === task.subject);

                return (
                  <div key={task.id} className="flex items-center gap-2 rounded bg-[#292929] p-2.5">
                    <button onClick={() => toggleTask(task.id)} className={task.completed ? "text-[#FF7628]" : "text-[#777777]"}>
                      <Check size={14} />
                    </button>
                    <button onClick={() => { setCalendarModal(false); openEditTask(task); }} className={`min-w-0 flex-1 truncate text-left text-[12px] ${task.completed ? "text-[#777777] line-through" : "text-[#dddddd]"}`}>
                      {task.title}
                    </button>
                    {subject && (
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: subject.color }} />
                    )}
                    <button onClick={() => deleteTask(task.id)} className="text-[#777777] hover:text-red-400">
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}

              {tasks.filter(t => t.deadline === calendarSelectedDate).length === 0 && (
                <p className="py-6 text-center text-[12px] text-[#777777]">
                  No tasks scheduled for this day.
                </p>
              )}
            </div>

            <button
              onClick={() => {
                setCalendarModal(false);
                openAddTask("", calendarSelectedDate);
              }}
              className="flex w-full items-center justify-center gap-2 rounded bg-[#FF7628] py-2.5 text-[12px] font-medium text-white hover:bg-[#c56a30]"
            >
              <Plus size={14} /> Add task
            </button>
          </div>
        </div>
      )}
            <style jsx global>{`
        .tapasya-theme[data-theme="light"][data-background="off"] { background:#f5f5f4 !important; color:#242424 !important; color-scheme:light; }
        .tapasya-theme[data-theme="light"][data-background="on"] { background-color:transparent !important; color:#242424 !important; color-scheme:light; }
        .tapasya-theme[data-theme="light"] [class~="bg-[#111111]"] { background:#f5f5f4 !important; }
        .tapasya-theme[data-theme="light"] [class~="bg-[#151515]"], .tapasya-theme[data-theme="light"] [class~="bg-[#191919]"], .tapasya-theme[data-theme="light"] [class~="bg-[#1a1a1a]"], .tapasya-theme[data-theme="light"] [class~="bg-[#1b1b1b]"], .tapasya-theme[data-theme="light"] [class~="bg-[#1c1c1c]"], .tapasya-theme[data-theme="light"] [class~="bg-[#202020]"], .tapasya-theme[data-theme="light"] [class~="bg-[#222222]"], .tapasya-theme[data-theme="light"] [class~="bg-[#242424]"], .tapasya-theme[data-theme="light"] [class~="bg-[#252525]"], .tapasya-theme[data-theme="light"] [class~="bg-[#292929]"], .tapasya-theme[data-theme="light"] [class~="bg-[#303030]"], .tapasya-theme[data-theme="light"] [class~="bg-[#30251f]"], .tapasya-theme[data-theme="light"] [class~="bg-[#1c1713]"] { background:#ffffff !important; }
        .tapasya-theme[data-theme="light"] [class~="text-white"], .tapasya-theme[data-theme="light"] [class~="text-[#e5e5e5]"], .tapasya-theme[data-theme="light"] [class~="text-[#e6e6e6]"], .tapasya-theme[data-theme="light"] [class~="text-[#e0e0e0]"], .tapasya-theme[data-theme="light"] [class~="text-[#dddddd]"], .tapasya-theme[data-theme="light"] [class~="text-[#d0d0d0]"], .tapasya-theme[data-theme="light"] [class~="text-[#cccccc]"], .tapasya-theme[data-theme="light"] [class~="text-[#cfcfcf]"] { color:#242424 !important; }
        /* In light mode, ALL muted/grey text is made black for clear contrast */
        .tapasya-theme[data-theme="light"] [class*="text-gray-"],
        .tapasya-theme[data-theme="light"] [class*="text-slate-"],
        .tapasya-theme[data-theme="light"] [class*="text-zinc-"],
        .tapasya-theme[data-theme="light"] [class*="text-neutral-"],
        .tapasya-theme[data-theme="light"] [class~="text-[#999999]"], .tapasya-theme[data-theme="light"] [class~="text-[#888888]"], .tapasya-theme[data-theme="light"] [class~="text-[#777777]"], .tapasya-theme[data-theme="light"] [class~="text-[#666666]"], .tapasya-theme[data-theme="light"] [class~="text-[#555555]"], .tapasya-theme[data-theme="light"] [class~="text-[#5f5f5f]"], .tapasya-theme[data-theme="light"] [class~="text-[#aaaaaa]"], .tapasya-theme[data-theme="light"] [class~="text-[#bbbbbb]"], .tapasya-theme[data-theme="light"] [class~="text-[#b0b0b0]"], .tapasya-theme[data-theme="light"] [class~="text-[#c0c0c0]"] { color:#000000 !important; opacity:1 !important; }
        .tapasya-theme[data-theme="light"] svg:not([style*="color"]), .tapasya-theme[data-theme="light"] svg { opacity:1 !important; }
        .tapasya-theme[data-theme="light"] [class*="opacity-"] { opacity:1 !important; }
        .tapasya-theme[data-theme="light"] [class*="border-[#"] { border-color:#e5e5e5 !important; }
        .tapasya-theme[data-theme="light"] input, .tapasya-theme[data-theme="light"] textarea, .tapasya-theme[data-theme="light"] select { background:#ffffff !important; color:#242424 !important; border-color:#d4d4d4 !important; }

        /* Light mode: dark hover ki jagah light orange */
        .tapasya-theme[data-theme="light"] [class*="hover:bg-[#"]:not([class*="hover:bg-[#c56a30]"]):not([class*="hover:bg-[#ff8b49]"]):hover {
          background-color:#FFE4D1 !important;
        }

        /* Light mode: hover pe text dark orange */
        .tapasya-theme[data-theme="light"] [class*="hover:text-white"]:hover,
        .tapasya-theme[data-theme="light"] [class*="hover:text-[#dddddd]"]:hover {
          color:#C2410C !important;
        }
                  /* World section: side border aur shadow hatao */
        .tapasya-theme .tapasya-world { border:0 !important; box-shadow:none !important; }

        /* Light mode: black boxes ko light orange */
        .tapasya-theme[data-theme="light"] [class~="bg-[#171717]"],
        .tapasya-theme[data-theme="light"] [class~="bg-[#101010]"],
        .tapasya-theme[data-theme="light"] [class~="bg-[#1d1d1d]"],
        .tapasya-theme[data-theme="light"] [class~="bg-[#14231a]"],
        .tapasya-theme[data-theme="light"] [class~="bg-[#2b211b]"] {
          background-color:#FFE4D1 !important;
          border-color:#FFD0AD !important;
        }

        /* LIVE badge ka text */
        .tapasya-theme[data-theme="light"] [class~="text-[#8fdaa9]"] { color:#15803D !important; }

        /* Halka text jo light mode mein dikh nahi raha */
        .tapasya-theme[data-theme="light"] [class~="text-[#eeeeee]"],
        .tapasya-theme[data-theme="light"] [class~="text-[#ddd]"],
        .tapasya-theme[data-theme="light"] [class~="text-[#d8d8d8]"],
        .tapasya-theme[data-theme="light"] [class~="text-[#c9c9c9]"],
        .tapasya-theme[data-theme="light"] [class~="text-[#c8c8c8]"],
        .tapasya-theme[data-theme="light"] [class~="text-[#c6c6c6]"],
        .tapasya-theme[data-theme="light"] [class~="text-[#c5c5c5]"],
        .tapasya-theme[data-theme="light"] [class~="text-[#bdbdbd]"] { color:#242424 !important; }
      
                .tapasya-theme[data-theme="light"] .rounded-xl[class~="bg-[#151515]"] {
          border:1px solid #e7e5e4 !important;
          border-radius:16px;
          box-shadow:0 2px 10px rgba(0,0,0,.04);
        }

        .tapasya-theme[data-theme="light"] header button.tab-active {
          background:#FFE4D1 !important;
          color:#C2410C !important;
        }

        /* Navigation: active tab text color (underline is drawn in the component) */
        .tapasya-theme[data-theme="dark"] .nav-tab[aria-current="page"] { color:#FF9A5C !important; }
        .tapasya-theme[data-theme="light"] .nav-tab[aria-current="page"] { color:#C2410C !important; }

                /* ===== DARK MODE: orange theme ===== */

        /* Orange borders wapas */
        .tapasya-theme[data-theme="dark"] [class~="border-[#FF7628]"] {
          border-color:#FF7628 !important;
        }

        /* Active tab */
        .tapasya-theme[data-theme="dark"] header button.tab-active {
          background-color:rgba(255,118,40,0.16) !important;
          color:#FF9A5C !important;
          box-shadow:inset 0 0 0 1px rgba(255,118,40,0.35);
        }

        /* Hover pe halka orange */
        .tapasya-theme[data-theme="dark"] [class*="hover:bg-[#"]:not([class*="hover:bg-[#ff8b49]"]):hover {
          background-color:rgba(255,118,40,0.12) !important;
        }

        /* Timer card glow */
        .tapasya-theme[data-theme="dark"] section.timer-glow {
          background:radial-gradient(ellipse at center, rgba(255,118,40,0.22) 0%, rgba(255,118,40,0.07) 45%, rgba(255,255,255,0.04) 75%) !important;
          border-color:rgba(255,118,40,0.35) !important;
          box-shadow:0 0 45px rgba(255,118,40,0.16) !important;
        }

        /* Cards pe hover karne par orange border */
        .tapasya-theme[data-theme="dark"] .rounded-xl[class~="bg-[#151515]"]:not(.timer-glow):hover,
        .tapasya-theme[data-theme="dark"] .rounded-xl[class~="bg-[#171717]"]:hover {
          border-color:rgba(255,118,40,0.45) !important;
        }`}</style>
        {/* <SnowFall showToggle /> */}
    </main>
  );
}