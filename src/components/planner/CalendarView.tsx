"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import {
  TaskItem, colorOf, fromKey, tint, toKey,
  type PlannerSubject, type PlannerTask, type TaskActions,
} from "./shared";
import { formatStudy, useStudyHours } from "./useStudyHours";
import "./planner.css";

type Props = TaskActions & {
  subjects: PlannerSubject[];
  tasks: PlannerTask[];
  month: Date | null;
  selectedDate: string;
  todayKey: string;
  onSelectDate: (key: string) => void;
  onChangeMonth: (direction: number) => void;
  onToday: () => void;
  onAddTask: (date: string) => void;
};

// Full weeks (Monday first) covering the month
function monthDays(month: Date) {
  const year = month.getFullYear();
  const m = month.getMonth();
  const offset = (new Date(year, m, 1).getDay() + 6) % 7;
  const count = Math.ceil((offset + new Date(year, m + 1, 0).getDate()) / 7) * 7;
  return Array.from({ length: count }, (_, i) => new Date(year, m, 1 - offset + i));
}

export default function CalendarView({
  subjects, tasks, month, selectedDate, todayKey,
  onSelectDate, onChangeMonth, onToday, onAddTask, ...actions
}: Props) {
  // hooks must run before the early return below
  const hours = useStudyHours(month ? monthDays(month).map(toKey) : []);

  if (!month || !selectedDate) return null;

  const prefix = toKey(month).slice(0, 7);
  const monthTasks = tasks.filter(t => t.deadline.startsWith(prefix));
  const monthDone = monthTasks.filter(t => t.completed).length;
  const agenda = tasks.filter(t => t.deadline === selectedDate);
  const selected = fromKey(selectedDate);
  const loading = !(toKey(monthDays(month)[0]) in hours);
  const monthStudy = formatStudy(
    Object.entries(hours).reduce((sum, [key, ms]) => key.startsWith(prefix) ? sum + ms : sum, 0),
  );
  const dayStudy = formatStudy(hours[selectedDate] ?? 0);

  // Moving to another month also moves the selection there
  const changeMonth = (direction: number) => {
    const next = new Date(month.getFullYear(), month.getMonth() + direction, 1);
    onChangeMonth(direction);
    onSelectDate(todayKey.startsWith(toKey(next).slice(0, 7)) ? todayKey : toKey(next));
  };

  const pickDay = (day: Date) => {
    const diff = (day.getFullYear() - month.getFullYear()) * 12 + day.getMonth() - month.getMonth();
    if (diff) onChangeMonth(diff);
    onSelectDate(toKey(day));
  };

  return (
    <div className="tp tp-calendar">
      <div className="tp-card tp-month">
        <div className="tp-bar">
          <div>
            <h1 className="tp-title">
              {month.toLocaleDateString("en-US", { month: "long" })} <em>{month.getFullYear()}</em>
            </h1>
            <p className="tp-sub">
              {monthTasks.length ? `${monthDone} of ${monthTasks.length} tasks done this month` : "No tasks this month"}
              {monthStudy && `, ${monthStudy} studied`}
            </p>
          </div>
          <div className="tp-nav">
            <button type="button" className="tp-icon" onClick={() => changeMonth(-1)} aria-label="Previous month"><ChevronLeft size={16} /></button>
            <button type="button" className="tp-pill" onClick={onToday}>Today</button>
            <button type="button" className="tp-icon" onClick={() => changeMonth(1)} aria-label="Next month"><ChevronRight size={16} /></button>
          </div>
        </div>

        <div className="tp-grid tp-weekdays">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(name => <span key={name}>{name}</span>)}
        </div>

        <div className="tp-grid">
          {monthDays(month).map((day, index) => {
            const key = toKey(day);
            const list = tasks.filter(t => t.deadline === key);
            const studied = formatStudy(hours[key] ?? 0);

            // hours take one line, so show one task chip less on studied days
            const shown = studied ? 1 : 2;

            return (
              <button
                key={key}
                type="button"
                style={{ "--i": index } as React.CSSProperties}
                onClick={() => pickDay(day)}
                aria-pressed={key === selectedDate}
                aria-label={`${day.toDateString()}, ${list.length} tasks${studied ? `, ${studied} studied` : ""}`}
                className={[
                  "tp-cell",
                  day.getMonth() !== month.getMonth() && "is-outside",
                  (day.getDay() === 0 || day.getDay() === 6) && "is-weekend",
                  key === todayKey && "is-today",
                  key === selectedDate && "is-selected",
                  loading && key <= todayKey && "is-loading",
                  // heatmap shade: under 1h, 1h to 2h, 2h or more
                  studied && `heat-${hours[key] >= 7200000 ? 3 : hours[key] >= 3600000 ? 2 : 1}`,
                ].filter(Boolean).join(" ")}
              >
                <span className="tp-cell-num">{day.getDate()}</span>
                <span className="tp-chips">
                  {list.slice(0, shown).map(t => (
                    <span key={t.id} className={`tp-chip ${t.completed ? "is-done" : ""}`} style={tint(colorOf(subjects, t.subject))}>
                      {t.title}
                    </span>
                  ))}
                  {list.length > shown && <span className="tp-more">+{list.length - shown} more</span>}
                </span>
                <span className="tp-dots">
                  {list.slice(0, 3).map(t => <i key={t.id} style={tint(colorOf(subjects, t.subject))} />)}
                </span>
                {studied && <span className="tp-hours">{studied}</span>}
              </button>
            );
          })}
        </div>
      </div>

      <aside className="tp-card tp-agenda">
        <p className="tp-eyebrow">{selectedDate === todayKey ? "Today" : selected.toLocaleDateString("en-US", { weekday: "long" })}</p>
        <h2 className="tp-agenda-date">{selected.toLocaleDateString("en-US", { day: "numeric", month: "long" })}</h2>
        <p className="tp-sub">
          {agenda.length ? `${agenda.filter(t => t.completed).length} of ${agenda.length} done` : "No tasks"}
        </p>
        {dayStudy
          ? <p className="tp-day-study"><strong>{dayStudy}</strong> studied</p>
          : <p className="tp-sub">No study time recorded</p>}

        <div className="tp-list">
          {agenda.map(task => (
            <TaskItem key={task.id} task={task} color={colorOf(subjects, task.subject)} label={task.subject || "No subject"} {...actions} />
          ))}
          {!agenda.length && <p className="tp-blank">No tasks scheduled for this day.</p>}
        </div>

        <button type="button" className="tp-primary tp-wide" onClick={() => onAddTask(selectedDate)}>
          <Plus size={14} /> Add task
        </button>
      </aside>
    </div>
  );
}
