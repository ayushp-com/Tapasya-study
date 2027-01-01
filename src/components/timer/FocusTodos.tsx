"use client";

import { Check, ListChecks, Plus } from "lucide-react";

type Task = { id: number; title: string; subject: string; deadline: string; completed: boolean };

/** Today's tasks, shown beside the timer while focus mode is on. Uses tasks already in memory (no extra requests). */
export default function FocusTodos({
  tasks, todayKey, onToggle, onAdd,
}: {
  tasks: Task[];
  todayKey: string;
  onToggle: (id: number) => void;
  onAdd: () => void;
}) {
  const today = todayKey ? tasks.filter(task => task.deadline === todayKey) : [];
  const list = [...today].sort((a, b) => Number(a.completed) - Number(b.completed) || b.id - a.id);
  const done = today.filter(task => task.completed).length;
  const percent = today.length ? Math.round((done / today.length) * 100) : 0;

  // div (not section/header) so the site-wide section/header theme styles do not apply here
  return (
    <div className="tm-todo" role="region" aria-label="Today's tasks">
      <div className="tm-todo-head">
        <span className="tm-todo-icon" aria-hidden="true"><ListChecks size={17} /></span>
        <div className="tm-todo-heading">
          <h3>Today&apos;s tasks</h3>
          <p>{today.length ? (done === today.length ? "All done. Great work! 🎉" : `${done} of ${today.length} done`) : "Nothing planned yet"}</p>
        </div>
        <button type="button" className="tm-todo-add" onClick={onAdd} aria-label="Add task for today"><Plus size={14} /> Add</button>
      </div>

      {today.length > 0 && (
        <div className="tm-todo-meter" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>
      )}

      {list.length ? (
        <ul className="tm-todo-list">
          {list.map(task => (
            <li key={task.id} className={task.completed ? "is-done" : ""}>
              <button type="button" className="tm-todo-check" onClick={() => onToggle(task.id)} aria-label={task.completed ? "Mark as not done" : "Mark as done"} aria-pressed={task.completed}>
                <Check size={12} strokeWidth={3.5} />
              </button>
              <span className="tm-todo-title">{task.title}</span>
              {task.subject && <em>{task.subject}</em>}
            </li>
          ))}
        </ul>
      ) : (
        <button type="button" className="tm-todo-empty" onClick={onAdd}>
          <Plus size={16} />
          <span>Plan your day</span>
          <small>Add what you want to finish today, then tick it off between sessions.</small>
        </button>
      )}
    </div>
  );
}