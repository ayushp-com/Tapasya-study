"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronDown, ChevronUp, MoreVertical, Pause, Pencil, Play, Plus, Share2, Trash2 } from "lucide-react";
import "./timer.css";

export type TimerSubject = { id: number; name: string; color: string; targetHours: number };

type Props<T extends TimerSubject> = {
  todayLabel: string;
  subjects: T[];
  activeId: number | null;
  startedAt: string | null;
  now: number;
  totalSeconds: number;
  secondsFor: (name: string) => number;
  onToggle: (id: number) => void;
  onPause: () => void;
  onAdd: () => void;
  onEdit: (subject: T) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onDelete: (id: number) => void;
  onShare: () => void;
  /** Shown under the focus card while the timer is running */
  children?: ReactNode;
};

const clock = (total: number) =>
  `${Math.floor(total / 3600)}:${String(Math.floor((total % 3600) / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

const short = (total: number) => {
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
};

const percentOf = (done: number, goal: number) => (goal ? Math.min(100, Math.floor((done / goal) * 100)) : 0);

const tint = (color: string, percent?: number) =>
  ({ "--c": color, ...(percent !== undefined ? { "--p": percent } : {}) }) as CSSProperties;

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? "Burning the midnight oil" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 21 ? "Good evening" : "Late night focus";
};

const R = 108;
const LENGTH = 2 * Math.PI * R;

function Dial({ percent, live, children }: { percent: number; live?: boolean; children: ReactNode }) {
  return (
    <div className={`tm-dial ${live ? "is-live" : ""}`}>
      <span className="tm-dial-glow" aria-hidden="true" />
      <svg viewBox="0 0 240 240" aria-hidden="true">
        <defs>
          <linearGradient id="tm-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: "var(--c-soft, var(--c, var(--accent)))" }} />
            <stop offset="100%" style={{ stopColor: "var(--c, var(--accent))" }} />
          </linearGradient>
        </defs>
        {/* 60 minute ticks */}
        <circle cx="120" cy="120" r="119" className="tm-ticks" strokeDasharray={`1.2 ${(2 * Math.PI * 119) / 60 - 1.2}`} />
        <circle cx="120" cy="120" r={R} className="tm-track" />
        <circle
          cx="120" cy="120" r={R} className="tm-value"
          strokeDasharray={LENGTH}
          strokeDashoffset={LENGTH - (LENGTH * percent) / 100}
          style={{ visibility: percent ? "visible" : "hidden" }}
        />
      </svg>
      <div className="tm-dial-text">{children}</div>
    </div>
  );
}

export default function TimerView<T extends TimerSubject>({
  todayLabel, subjects, activeId, startedAt, now, totalSeconds, secondsFor,
  onToggle, onPause, onAdd, onEdit, onMove, onDelete, onShare, children,
}: Props<T>) {
  const [menuId, setMenuId] = useState<number | null>(null);

  // Close the subject menu on an outside click or Escape
  useEffect(() => {
    if (menuId === null) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest(".tm-menu-wrap")) setMenuId(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuId(null);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuId]);

  if (activeId !== null) {
    const subject = subjects.find(s => s.id === activeId);
    const done = subject ? secondsFor(subject.name) : totalSeconds;
    const goal = (subject?.targetHours ?? 0) * 3600;
    const session = startedAt && now ? Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000)) : 0;

    return (
      <div className="tm">
        <div className="tm-card tm-focus" style={tint(subject?.color ?? "#ff7628")}>
          <p className="tm-pill"><i /> Focusing on {subject?.name ?? "Study session"}</p>
          <Dial percent={percentOf(done, goal)} live>
            <small>This session</small>
            <strong role="timer">{clock(session)}</strong>
            <small>{goal ? `${percentOf(done, goal)}% of subject goal` : "Keep going"}</small>
          </Dial>
          <div className="tm-pair">
            <div><small>{subject?.name ?? "Subject"} today</small><b>{clock(done)}</b></div>
            <div><small>Total today</small><b>{clock(totalSeconds)}</b></div>
          </div>
          <button type="button" className="tm-primary tm-big" onClick={onPause}><Pause size={16} fill="currentColor" /> Pause</button>
        </div>
        {children}
      </div>
    );
  }

  const goal = subjects.reduce((sum, s) => sum + s.targetHours * 3600, 0);
  const percent = percentOf(totalSeconds, goal);
  const message =
    !goal ? "Set a daily target for your subjects." :
    percent >= 100 ? "Daily goal complete. Brilliant work! 🎉" :
    percent >= 50 ? "More than halfway. Stay with it! 🔥" :
    totalSeconds ? "Good start. Keep the momentum going." :
    "Pick a subject and start your first session.";

  return (
    <div className="tm">
      <div className="tm-card tm-hero" style={tint("#ff7628")}>
        <Dial percent={percent}>
          <small>{todayLabel}</small>
          <strong>{clock(totalSeconds)}</strong>
          <small>studied today</small>
        </Dial>

        <div className="tm-summary">
          <span className="tm-eyebrow">{greeting()}</span>
          <h1>{percent}% <span>of daily goal</span></h1>
          <p>{message}</p>
          <div className="tm-pair">
            <div><small>Daily goal</small><b>{short(goal)}</b></div>
            <div><small>Remaining</small><b>{short(Math.max(0, goal - totalSeconds))}</b></div>
          </div>
          {/* <button type="button" className="tm-ghost" onClick={onShare}><Share2 size={14} /> Share study card</button> */}
        </div>
      </div>

      <div className="tm-bar">
        <h2>Subjects <em>{subjects.length}</em></h2>
        <button type="button" className="tm-primary" onClick={onAdd}><Plus size={15} /> Add subject</button>
      </div>

      <div className="tm-grid">
        {subjects.map((subject, index) => {
          const done = secondsFor(subject.name);
          const target = subject.targetHours * 3600;
          const pct = percentOf(done, target);
          const open = menuId === subject.id;
          const choose = (action: () => void) => () => { setMenuId(null); action(); };

          return (
            <div key={subject.id} className={`tm-card tm-subject ${open ? "is-open" : ""} ${done ? "has-time" : ""}`} style={tint(subject.color, pct)}>
              <button type="button" className="tm-play" onClick={() => onToggle(subject.id)} aria-label={`Start ${subject.name}`}>
                <span><Play size={17} fill="currentColor" /></span>
              </button>

              <div className="tm-info">
                <div className="tm-line">
                  <h3>{subject.name}</h3>
                  <b>{clock(done)}</b>
                </div>
                <div className="tm-meter"><span style={{ width: `${pct}%` }} /></div>
                <p>
                  {!target ? "No daily target" : done >= target ? "Target complete ✓" : `${pct}% of ${short(target)}`}
                </p>
              </div>

              <div className="tm-menu-wrap">
                <button type="button" className="tm-more" onClick={() => setMenuId(open ? null : subject.id)} aria-label={`Options for ${subject.name}`} aria-expanded={open}>
                  <MoreVertical size={16} />
                </button>
                {open && (
                  <div className="tm-menu">
                    <button type="button" onClick={choose(() => onEdit(subject))}><Pencil size={13} /> Edit subject</button>
                    <button type="button" onClick={choose(() => onMove(index, -1))} disabled={index === 0}><ChevronUp size={13} /> Move up</button>
                    <button type="button" onClick={choose(() => onMove(index, 1))} disabled={index === subjects.length - 1}><ChevronDown size={13} /> Move down</button>
                    <button type="button" className="tm-danger" onClick={choose(() => onDelete(subject.id))}><Trash2 size={13} /> Delete subject</button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!subjects.length && <p className="tm-card tm-blank">No subjects yet. Add one to start the timer.</p>}
    </div>
  );
}
