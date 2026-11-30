"use client";

import { Check, Pencil, Trash2 } from "lucide-react";
import type { CSSProperties } from "react";

export type PlannerSubject = { id: number; name: string; color: string };

export type PlannerTask = {
  id: number;
  title: string;
  subject: string;
  deadline: string;
  completed: boolean;
};

export type TaskActions = {
  onToggle: (id: number) => void;
  onEdit: (task: PlannerTask) => void;
  onDelete: (id: number) => void;
};

export const ACCENT = "#FF7628";

export const toKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export const fromKey = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const colorOf = (subjects: PlannerSubject[], name: string) =>
  subjects.find(s => s.name === name)?.color ?? ACCENT;

// Passes a subject colour to CSS as --c
export const tint = (color: string) => ({ "--c": color }) as CSSProperties;

export function ProgressRing({ done, total }: { done: number; total: number }) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  const radius = 34;
  const length = 2 * Math.PI * radius;

  return (
    <div className="tp-ring" role="img" aria-label={`${done} of ${total} tasks completed`}>
      <svg viewBox="0 0 80 80">
        <circle cx="40" cy="40" r={radius} className="tp-ring-track" />
        <circle
          cx="40" cy="40" r={radius} className="tp-ring-value"
          strokeDasharray={length}
          strokeDashoffset={length - (length * percent) / 100}
          style={{ visibility: percent ? "visible" : "hidden" }}
        />
      </svg>
      <span>{percent}%</span>
    </div>
  );
}

export function TaskItem({
  task, color, label, onToggle, onEdit, onDelete,
}: TaskActions & { task: PlannerTask; color: string; label?: string }) {
  return (
    <div className={`tp-task ${task.completed ? "is-done" : ""}`} style={tint(color)}>
      <button
        type="button"
        className="tp-check"
        onClick={() => onToggle(task.id)}
        aria-pressed={task.completed}
        aria-label={task.completed ? "Mark as pending" : "Mark as done"}
      >
        <Check size={12} strokeWidth={3.5} />
      </button>
      <button type="button" className="tp-task-body" onClick={() => onEdit(task)}>
        <span className="tp-task-title">{task.title}</span>
        {label && <span className="tp-task-label">{label}</span>}
      </button>
      <button type="button" className="tp-icon tp-quiet" onClick={() => onEdit(task)} aria-label="Edit task">
        <Pencil size={13} />
      </button>
      <button type="button" className="tp-icon tp-quiet tp-danger" onClick={() => onDelete(task.id)} aria-label="Delete task">
        <Trash2 size={13} />
      </button>
    </div>
  );
}
