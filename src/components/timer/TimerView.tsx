"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Check, ChevronDown, ChevronUp, MoreVertical, Pause, Pencil, Play, Plus, Share2, Trash2, X } from "lucide-react";
import "./timer.css";
import "./focus.css";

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
  /** Custom daily goal in hours (saved on the profile). null/undefined = use the sum of subject targets */
  dailyGoalHours?: number | null;
  onSetDailyGoal?: (hours: number | null) => void;
  /** Shown under the focus card while the timer is running */
  children?: ReactNode;
  /** Focus mode: shown beside the focus card (slides in) while the timer is running. Replaces children. */
  aside?: ReactNode;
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
  onToggle, onPause, onAdd, onEdit, onMove, onDelete, onShare, dailyGoalHours, onSetDailyGoal, children, aside,
}: Props<T>) {
  const [menuId, setMenuId] = useState<number | null>(null);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState("");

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

    const focusCard = (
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
    );

    if (aside) {
      return (
        <div className="tm tm-split" style={tint(subject?.color ?? "#ff7628")}>
          <div className="tm-split-main">{focusCard}</div>
          <aside className="tm-split-aside"><div className="tm-split-inner">{aside}</div></aside>
        </div>
      );
    }

    return (
      <div className="tm">
        {focusCard}
        {children}
      </div>
    );
  }

  const autoGoal = subjects.reduce((sum, s) => sum + s.targetHours * 3600, 0);
  const customGoal = dailyGoalHours && dailyGoalHours > 0 ? Math.round(dailyGoalHours * 3600) : 0;
  const goal = customGoal || autoGoal;

  const startGoalEdit = () => {
    setGoalDraft(String(+(goal / 3600).toFixed(2)));
    setEditingGoal(true);
  };
  const saveGoal = () => {
    const hours = Number(goalDraft);
    if (!Number.isFinite(hours) || hours <= 0 || hours > 24) return;
    onSetDailyGoal?.(Math.round(hours * 100) / 100);
    setEditingGoal(false);
  };
  const resetGoal = () => {
    onSetDailyGoal?.(null);
    setEditingGoal(false);
  };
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
            <div className="tm-goal">
              <small>Daily goal{customGoal ? "" : " · auto"}</small>
              {editingGoal ? (
                <form className="tm-goal-form" onSubmit={event => { event.preventDefault(); saveGoal(); }}>
                  <input
                    type="number" min={0.5} max={24} step={0.5} autoFocus
                    value={goalDraft} onChange={event => setGoalDraft(event.target.value)}
                    onKeyDown={event => event.key === "Escape" && setEditingGoal(false)}
                    aria-label="Daily goal in hours"
                  />
                  <span>h</span>
                  <button type="submit" aria-label="Save goal" className="tm-goal-ok"><Check size={14} /></button>
                  <button type="button" aria-label="Cancel" onClick={() => setEditingGoal(false)}><X size={14} /></button>
                </form>
              ) : (
                <button type="button" className="tm-goal-btn" onClick={startGoalEdit} disabled={!onSetDailyGoal} title="Set daily goal">
                  <b>{short(goal)}</b> <Pencil size={12} />
                </button>
              )}
              {editingGoal && customGoal > 0 && (
                <button type="button" className="tm-goal-reset" onClick={resetGoal}>Use subject targets</button>
              )}
            </div>
            <div><small>Remaining</small><b>{short(Math.max(0, goal - totalSeconds))}</b></div>
          </div>
          {/* <button type="button" className="tm-ghost" onClick={onShare}><Share2 size={14} /> Share study card</button> */}
        </div>
      </div>

      <div className="tm-bar">
        <h2>Subjects <em>{subjects.length}</em></h2>
        <button type="button" className="tm-primary tm-add" onClick={onAdd}><Plus size={15} /> Add subject</button>
      </div>

      <div className="tm-grid">
        {subjects.map((subject, index) => {
          const done = secondsFor(subject.name);
          const target = subject.targetHours * 3600;
          const pct = percentOf(done, target);
          const open = menuId === subject.id;
          const choose = (action: () => void) => () => { setMenuId(null); action(); };

          return (
            <div key={subject.id} className={`tm-card tm-subject ${open ? "is-open" : ""} ${done ? "has-time" : ""} ${target && done >= target ? "is-done" : ""}`} style={tint(subject.color, pct)}>
              <div className="tm-top">
                <div className="tm-badge" aria-hidden="true"><span>{subject.name.trim().charAt(0)}</span></div>
                <div className="tm-title">
                  <h3>{subject.name}</h3>
                  <p>{target ? `Daily goal · ${short(target)}` : "No daily target"}</p>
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

              <div className="tm-mid">
                <b className="tm-time">{clock(done)}</b>
                <button type="button" className="tm-start" onClick={() => onToggle(subject.id)} aria-label={`Start ${subject.name}`}>
                  <Play size={12} fill="currentColor" /> Start
                </button>
              </div>

              <div>
                <div className="tm-meter"><span style={{ width: `${pct}%` }} /></div>
                <div className="tm-caption">
                  <span>{!target ? "Set a target to track progress" : done >= target ? "Target complete ✓" : `${pct}% done`}</span>
                  {!!target && done < target && <span>{short(target - done)} left</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {!subjects.length && <p className="tm-card tm-blank">No subjects yet. Add one to start the timer.</p>}
    </div>
  );
}