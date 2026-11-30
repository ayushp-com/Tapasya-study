"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import {
  ACCENT, ProgressRing, TaskItem, colorOf, fromKey, tint, toKey,
  type PlannerSubject, type PlannerTask, type TaskActions,
} from "./shared";
import "./planner.css";

type Props = TaskActions & {
  subjects: PlannerSubject[];
  tasks: PlannerTask[];
  week: Date[];
  selectedDate: string;
  todayKey: string;
  onSelectDate: (key: string) => void;
  onChangeWeek: (direction: number) => void;
  onToday: () => void;
  onAddTask: (subject: string, date: string) => void;
};

export default function TodoPlanner({
  subjects, tasks, week, selectedDate, todayKey,
  onSelectDate, onChangeWeek, onToday, onAddTask, ...actions
}: Props) {
  if (!selectedDate || !week.length) return null;

  const dayTasks = tasks.filter(t => t.deadline === selectedDate);
  const done = dayTasks.filter(t => t.completed).length;
  const left = dayTasks.length - done;
  const date = fromKey(selectedDate);

  const message = !dayTasks.length
    ? "Nothing planned yet. Add your first task."
    : left === 0
    ? "All done. Great work! 🎉"
    : `${left} ${left === 1 ? "task" : "tasks"} left. Keep going!`;

  // Tasks without a subject (e.g. added from the calendar) get their own card
  const others = dayTasks.filter(t => !subjects.some(s => s.name === t.subject));
  const groups = [
    ...subjects.map(s => ({
      key: String(s.id), name: s.name, subject: s.name, color: s.color,
      items: dayTasks.filter(t => t.subject === s.name),
    })),
    ...(others.length ? [{ key: "other", name: "Other", subject: "", color: ACCENT, items: others }] : []),
  ];

  return (
    <div className="tp">
      <div className="tp-card tp-hero">
        <div className="tp-hero-text">
          <p className="tp-eyebrow">{selectedDate === todayKey ? "Today" : date.toLocaleDateString("en-US", { weekday: "long" })}</p>
          <h1 className="tp-title">{date.toLocaleDateString("en-US", { day: "numeric", month: "long" })}</h1>
          <p className="tp-sub">{message}</p>
          <button type="button" className="tp-primary" onClick={() => onAddTask(subjects[0]?.name ?? "", selectedDate)}>
            <Plus size={14} /> Add task
          </button>
        </div>
        <ProgressRing done={done} total={dayTasks.length} />
      </div>

      <div className="tp-card tp-week">
        <div className="tp-bar">
          <span className="tp-bar-title">
            {week[0].toLocaleDateString("en-US", { day: "numeric", month: "short" })}
            {" – "}
            {week[week.length - 1].toLocaleDateString("en-US", { day: "numeric", month: "short" })}
          </span>
          <div className="tp-nav">
            <button type="button" className="tp-icon" onClick={() => onChangeWeek(-1)} aria-label="Previous week"><ChevronLeft size={16} /></button>
            <button type="button" className="tp-pill" onClick={onToday}>Today</button>
            <button type="button" className="tp-icon" onClick={() => onChangeWeek(1)} aria-label="Next week"><ChevronRight size={16} /></button>
          </div>
        </div>

        <div className="tp-days">
          {week.map(day => {
            const key = toKey(day);
            const list = tasks.filter(t => t.deadline === key);
            const pending = list.filter(t => !t.completed);

            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectDate(key)}
                aria-pressed={key === selectedDate}
                aria-label={`${day.toDateString()}, ${pending.length} pending`}
                className={`tp-day ${key === selectedDate ? "is-selected" : ""} ${key === todayKey ? "is-today" : ""}`}
              >
                <span className="tp-day-name">{day.toLocaleDateString("en-US", { weekday: "short" })}</span>
                <span className="tp-day-num">{day.getDate()}</span>
                <span className="tp-dots">
                  {list.length > 0 && !pending.length && <span className="tp-all-done">✓</span>}
                  {pending.slice(0, 3).map(t => (
                    <i key={t.id} style={tint(colorOf(subjects, t.subject))} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="tp-subjects">
        {groups.map(group => {
          const finished = group.items.filter(t => t.completed).length;

          return (
            <div key={group.key} className="tp-card tp-subject" style={tint(group.color)}>
              <div className="tp-subject-head">
                <span className="tp-badge">{group.name.charAt(0).toUpperCase()}</span>
                <div className="tp-subject-info">
                  <h2>{group.name}</h2>
                  <p>{group.items.length ? `${finished} of ${group.items.length} done` : "No tasks"}</p>
                </div>
                <button type="button" className="tp-add" onClick={() => onAddTask(group.subject, selectedDate)} aria-label={`Add task to ${group.name}`}>
                  <Plus size={15} />
                </button>
              </div>

              <div className="tp-progress">
                <span style={{ width: `${group.items.length ? (finished / group.items.length) * 100 : 0}%` }} />
              </div>

              <div className="tp-list">
                {group.items.map(task => (
                  <TaskItem key={task.id} task={task} color={group.color} {...actions} />
                ))}
                {!group.items.length && (
                  <button type="button" className="tp-empty" onClick={() => onAddTask(group.subject, selectedDate)}>
                    + Plan something
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
