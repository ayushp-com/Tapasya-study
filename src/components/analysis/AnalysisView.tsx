"use client";

import { useMemo, useState, type ReactNode } from "react";
import { RefreshCw, Clock3, Activity, CalendarCheck, Trophy } from "lucide-react";

export type AnalysisSession = {
  id: string;
  subject_name: string;
  started_at: string;
  ended_at: string | null;
  break_reason?: string | null;
  end_type?: string | null;
};

type Range = "today" | "7d" | "30d";
type Slice = { key: string; label: string; value: number; color: string; note?: string };

type Props = {
  range: Range;
  onRangeChange: (range: Range) => void;
  onRefresh: () => void;
  loading: boolean;
  error: string;
  sessions: AnalysisSession[];
  subjects: { name: string; color: string }[];
  /** Rendered between the stat tiles and the charts (the browser-extension card). */
  children?: ReactNode;
};

const FALLBACK = ["#FF7628", "#2196F3", "#22C55E", "#A78BFA", "#EC4899", "#14B8A6"];
const OTHER = "#9ca3af";
const MAX_SLICES = 5;

const fmt = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
};

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? "a" : "p"}`;
const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

// Keep the biggest slices and fold the rest into one grey "Other".
function topSlices(entries: Slice[]): Slice[] {
  const sorted = [...entries].filter(e => e.value > 0).sort((a, b) => b.value - a.value);
  if (sorted.length <= MAX_SLICES + 1) return sorted;
  const head = sorted.slice(0, MAX_SLICES);
  const rest = sorted.slice(MAX_SLICES);
  return [...head, { key: "other", label: "Other", value: rest.reduce((n, e) => n + e.value, 0), color: OTHER }];
}

function Donut({
  slices, centerValue, centerLabel, formatValue,
}: {
  slices: Slice[];
  centerValue: string;
  centerLabel: string;
  formatValue: (n: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const total = slices.reduce((n, s) => n + s.value, 0);
  const R = 46;
  const C = 2 * Math.PI * R;
  const active = hover !== null ? slices[hover] : null;
  let acc = 0;

  return (
    <div className="an-donut">
      <svg viewBox="0 0 120 120" className="an-donut-svg" role="img" aria-label={centerLabel}>
        <circle cx="60" cy="60" r={R} fill="none" stroke="var(--soft)" strokeWidth="13" />
        {slices.map((s, i) => {
          const frac = s.value / total;
          const len = Math.max(0.5, frac * C - (slices.length > 1 ? 2.5 : 0));
          const offset = -acc * C;
          acc += frac;
          return (
            <circle
              key={s.key}
              cx="60" cy="60" r={R} fill="none"
              stroke={s.color}
              strokeWidth={hover === i ? 16 : 13}
              strokeDasharray={`${len} ${C - len}`}
              strokeDashoffset={offset}
              transform="rotate(-90 60 60)"
              opacity={hover === null || hover === i ? 1 : 0.35}
              style={{ transition: "all .15s ease", cursor: "default" }}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            />
          );
        })}
        <text x="60" y="58" textAnchor="middle" className="an-c-value">
          {active ? formatValue(active.value) : centerValue}
        </text>
        <text x="60" y="73" textAnchor="middle" className="an-c-label">
          {active ? `${Math.round((active.value / total) * 100)}%` : centerLabel}
        </text>
      </svg>

      <ul className="an-legend">
        {slices.map((s, i) => (
          <li
            key={s.key}
            className={hover === i ? "is-on" : ""}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <i style={{ background: s.color }} />
            <span className="an-legend-name">{s.label}</span>
            <b>{formatValue(s.value)}</b>
            <em>{Math.round((s.value / total) * 100)}%</em>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function AnalysisView({
  range, onRangeChange, onRefresh, loading, error, sessions, subjects, children,
}: Props) {
  const [barHover, setBarHover] = useState<number | null>(null);

  const data = useMemo(() => {
    const now = Date.now();
    const periodStart = new Date(now);
    periodStart.setHours(0, 0, 0, 0);
    if (range !== "today") periodStart.setDate(periodStart.getDate() - (range === "7d" ? 6 : 29));
    const startMs = periodStart.getTime();

    const overlap = (s: AnalysisSession, from: number, to: number) => {
      const a = new Date(s.started_at).getTime();
      const b = s.ended_at ? new Date(s.ended_at).getTime() : now;
      return Math.max(0, Math.floor((Math.min(b, to, now) - Math.max(a, from)) / 1000));
    };

    const valid = sessions
      .filter(s => new Date(s.started_at).getTime() <= now)
      .sort((a, b) => new Date(a.started_at).getTime() - new Date(b.started_at).getTime());

    const durations = valid.map(s => overlap(s, startMs, now));
    const totalFocus = durations.reduce((n, d) => n + d, 0);
    const studyDays = new Set(valid.map(s => dayKey(new Date(s.started_at)))).size;
    const longest = durations.reduce((m, d) => Math.max(m, d), 0);

    // ---- subject donut
    const colorByName = new Map(subjects.map(s => [s.name.trim().toLowerCase(), s.color]));
    const bySubject = new Map<string, number>();
    valid.forEach((s, i) => {
      const name = (s.subject_name || "Study session").trim();
      bySubject.set(name, (bySubject.get(name) || 0) + durations[i]);
    });
    const subjectSlices = topSlices(
      Array.from(bySubject.entries()).map(([name, value], i) => ({
        key: name,
        label: name,
        value,
        color: colorByName.get(name.toLowerCase()) ?? FALLBACK[i % FALLBACK.length],
      }))
    );

    // ---- focus rhythm buckets (hourly for today, daily otherwise)
    let buckets: { start: number; end: number; label: string; tick: boolean }[];
    if (range === "today") {
      const nowH = new Date(now).getHours();
      const firstH = valid.length
        ? Math.min(...valid.map(s => new Date(Math.max(new Date(s.started_at).getTime(), startMs)).getHours()))
        : nowH;
      const from = Math.max(0, Math.min(firstH, nowH - 5));
      buckets = Array.from({ length: nowH - from + 1 }, (_, i) => {
        const s = new Date(periodStart); s.setHours(from + i);
        const e = new Date(periodStart); e.setHours(from + i + 1);
        return { start: s.getTime(), end: e.getTime(), label: hourLabel(from + i), tick: true };
      });
    } else {
      const n = range === "7d" ? 7 : 30;
      buckets = Array.from({ length: n }, (_, i) => {
        const s = new Date(periodStart); s.setDate(s.getDate() + i);
        const e = new Date(s); e.setDate(e.getDate() + 1);
        return {
          start: s.getTime(), end: e.getTime(),
          label: s.toLocaleDateString("en-US", range === "7d" ? { weekday: "short" } : { month: "short", day: "numeric" }),
          tick: range === "7d" || i % 5 === 0 || i === n - 1,
        };
      });
    }
    const bars = buckets.map(b => ({
      ...b,
      seconds: valid.reduce((n, s) => n + overlap(s, b.start, b.end), 0),
    }));
    const maxBar = Math.max(1, ...bars.map(b => b.seconds));
    const peakIdx = bars.reduce((best, b, i) => (b.seconds > bars[best].seconds ? i : best), 0);

    // ---- breaks: gaps (<= 2h, same day) between back-to-back sessions
    const gaps: { seconds: number; reason: string }[] = [];
    for (let i = 1; i < valid.length; i++) {
      const prev = valid[i - 1];
      if (!prev.ended_at) continue;
      const a = new Date(prev.ended_at);
      const b = new Date(valid[i].started_at);
      const gap = b.getTime() - a.getTime();
      if (dayKey(a) !== dayKey(b) || gap <= 0 || gap > 2 * 3600 * 1000) continue;
      const raw = prev.break_reason || "Not specified";
      gaps.push({ seconds: Math.floor(gap / 1000), reason: raw.startsWith("Other") ? "Other" : raw });
    }
    const byReason = new Map<string, { n: number; secs: number }>();
    gaps.forEach(g => {
      const cur = byReason.get(g.reason) ?? { n: 0, secs: 0 };
      byReason.set(g.reason, { n: cur.n + 1, secs: cur.secs + g.seconds });
    });
    const reasonSlices = topSlices(
      Array.from(byReason.entries()).map(([reason, v], i) => ({
        key: reason, label: reason, value: v.n,
        color: reason === "Not specified" ? OTHER : FALLBACK[i % FALLBACK.length],
      }))
    );
    const breakSeconds = gaps.reduce((n, g) => n + g.seconds, 0);

    const recent = valid.map((s, i) => ({ s, d: durations[i] })).reverse().slice(0, 6);

    return {
      totalFocus, sessionCount: valid.length, studyDays, longest,
      subjectSlices, bars, maxBar, peakIdx, reasonSlices, gapCount: gaps.length, breakSeconds, recent, colorByName,
    };
  }, [sessions, range, subjects]);

  const periodLabel = range === "today" ? "Today" : range === "7d" ? "Last 7 days" : "Last 30 days";
  const hovered = barHover !== null ? data.bars[barHover] : null;
  const peak = data.bars[data.peakIdx];
  const readout = hovered
    ? `${hovered.label} · ${fmt(hovered.seconds)}`
    : peak && peak.seconds > 0 ? `Peak ${peak.label} · ${fmt(peak.seconds)}` : "";

  const kpis = [
    { label: "Focus time", value: fmt(data.totalFocus), hint: periodLabel, Icon: Clock3 },
    { label: "Sessions", value: String(data.sessionCount), hint: `${data.studyDays} ${data.studyDays === 1 ? "day" : "days"} with study`, Icon: Activity },
    { label: "Daily average", value: fmt(data.studyDays ? data.totalFocus / data.studyDays : 0), hint: "per day you studied", Icon: CalendarCheck },
    { label: "Longest session", value: fmt(data.longest), hint: "single sitting", Icon: Trophy },
  ];

  return (
    <div className="an">
      <style>{CSS}</style>

      <div className="an-head">
        <div>
          <p className="an-eyebrow">Tapasya · Personal insights</p>
          <h1>Your day, in focus.</h1>
        </div>
        <div className="an-tools">
          <div className="an-seg" role="group" aria-label="Time range">
            {(["today", "7d", "30d"] as const).map(r => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => onRangeChange(r)}>
                {r === "today" ? "Today" : r === "7d" ? "7 days" : "30 days"}
              </button>
            ))}
          </div>
          <button type="button" className="an-icon" onClick={onRefresh} title="Refresh" aria-label="Refresh analytics">
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="an-card an-blank">Preparing your insights…</div>
      ) : error ? (
        <div className="an-card an-blank">
          <p>{error}</p>
          <button type="button" className="an-retry" onClick={onRefresh}>Try again</button>
        </div>
      ) : (
        <>
          <div className="an-kpis">
            {kpis.map(({ label, value, hint, Icon }) => (
              <div key={label} className="an-card an-kpi">
                <span className="an-kpi-icon"><Icon size={15} /></span>
                <p className="an-kpi-label">{label}</p>
                <p className="an-kpi-value">{value}</p>
                <p className="an-muted">{hint}</p>
              </div>
            ))}
          </div>

          {children}

          <div className="an-row an-row-wide">
            <div className="an-card">
              <div className="an-card-head">
                <div>
                  <h2>{range === "today" ? "Focus by hour" : "Focus by day"}</h2>
                  <p className="an-muted">{periodLabel}</p>
                </div>
                <span className="an-readout">{readout}</span>
              </div>
              {data.totalFocus === 0 ? (
                <p className="an-blank">No recorded study in this period yet.</p>
              ) : (
                <div className="an-bars" onMouseLeave={() => setBarHover(null)}>
                  {data.bars.map((b, i) => (
                    <div key={b.start} className="an-bar-col" onMouseEnter={() => setBarHover(i)}>
                      <div className="an-bar-track">
                        <div
                          className="an-bar"
                          style={{
                            height: `${b.seconds ? Math.max(4, (b.seconds / data.maxBar) * 100) : 0}%`,
                            opacity: barHover === null || barHover === i ? 1 : 0.45,
                          }}
                        />
                      </div>
                      <span className="an-tick">{b.tick ? b.label : ""}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="an-card">
              <div className="an-card-head">
                <div>
                  <h2>Subjects</h2>
                  <p className="an-muted">Where your focus went</p>
                </div>
              </div>
              {data.subjectSlices.length === 0 ? (
                <p className="an-blank">Appears after your first session.</p>
              ) : (
                <Donut slices={data.subjectSlices} centerValue={fmt(data.totalFocus)} centerLabel="total" formatValue={fmt} />
              )}
            </div>
          </div>

          <div className="an-row">
            <div className="an-card">
              <div className="an-card-head">
                <div>
                  <h2>Breaks</h2>
                  <p className="an-muted">
                    {data.gapCount > 0
                      ? `${data.gapCount} ${data.gapCount === 1 ? "break" : "breaks"} · ${fmt(data.breakSeconds)} between sessions`
                      : "Why you paused"}
                  </p>
                </div>
              </div>
              {data.reasonSlices.length === 0 ? (
                <p className="an-blank">Breaks show up after you stop one session and start another.</p>
              ) : (
                <Donut
                  slices={data.reasonSlices}
                  centerValue={String(data.gapCount)}
                  centerLabel={data.gapCount === 1 ? "break" : "breaks"}
                  formatValue={n => String(n)}
                />
              )}
            </div>

            <div className="an-card">
              <div className="an-card-head">
                <div>
                  <h2>Recent sessions</h2>
                  <p className="an-muted">Latest {data.recent.length || ""} in {periodLabel.toLowerCase()}</p>
                </div>
              </div>
              {data.recent.length === 0 ? (
                <p className="an-blank">No sessions recorded yet.</p>
              ) : (
                <ul className="an-sessions">
                  {data.recent.map(({ s, d }, i) => {
                    const name = s.subject_name || "Study session";
                    return (
                      <li key={s.id}>
                        <i style={{ background: data.colorByName.get(name.trim().toLowerCase()) ?? FALLBACK[i % FALLBACK.length] }} />
                        <div className="an-s-main">
                          <p className="an-s-name">{name}</p>
                          <p className="an-muted">
                            {new Date(s.started_at).toLocaleDateString([], { month: "short", day: "numeric" })} · {clock(s.started_at)}
                            {s.ended_at ? ` – ${clock(s.ended_at)}` : " · in progress"}
                          </p>
                        </div>
                        <b>{fmt(d)}</b>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const CSS = `
.an { --surface:#151515; --soft:#262626; --line:#2a2a2a; --text:#eeeeee; --muted:#8a8a8a; --accent:#FF7628;
  --accent-soft:rgba(255,118,40,.14); --shadow:none;
  max-width:1180px; margin:0 auto; padding:28px 16px 56px; color:var(--text); }
.tapasya-theme[data-theme="light"] .an { --surface:#ffffff; --soft:#f3efec; --line:#ebe7e4; --text:#242424; --muted:#6f6a66;
  --accent-soft:#FFE4D1; --shadow:0 1px 2px rgba(0,0,0,.04), 0 6px 20px rgba(0,0,0,.04); }
@media (min-width:640px){ .an { padding:32px 24px 64px; } }
.an, .an * { box-sizing:border-box; }
.an h1, .an h2, .an p, .an ul { margin:0; padding:0; }
.an ul { list-style:none; }
.an-head { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:16px; margin-bottom:24px; }
.an-eyebrow { font-size:10px; font-weight:700; letter-spacing:.24em; text-transform:uppercase; color:var(--accent); }
.an h1 { margin-top:8px; font-size:30px; font-weight:650; letter-spacing:-.02em; color:var(--text); }
.an-tools { display:flex; gap:8px; }
.an-seg { display:flex; padding:3px; border:1px solid var(--line); border-radius:10px; background:var(--surface); }
.an-seg button { padding:7px 14px; border:0; border-radius:7px; background:transparent; font-size:11.5px; font-weight:600; color:var(--muted); cursor:pointer; }
.an-seg button[aria-pressed="true"] { background:var(--accent-soft); color:var(--accent); }
.an-icon { display:flex; align-items:center; justify-content:center; width:36px; height:36px; border:1px solid var(--line); border-radius:10px; background:var(--surface); color:var(--muted); cursor:pointer; }
.an-icon:hover { color:var(--accent); }
.an-card { min-width:0; padding:20px; border:1px solid var(--line); border-radius:16px; background:var(--surface); box-shadow:var(--shadow); }
.an-card-head { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; margin-bottom:18px; }
.an h2 { font-size:14px; font-weight:650; color:var(--text); }
.an-muted { margin-top:3px; font-size:11px; line-height:1.5; color:var(--muted); }
.an-blank { padding:36px 12px; text-align:center; font-size:12px; color:var(--muted); }
.an-retry { margin-top:14px; padding:8px 16px; border:0; border-radius:8px; background:var(--accent); font-size:11.5px; font-weight:700; color:#111; cursor:pointer; }

.an-kpis { display:grid; grid-template-columns:repeat(2,1fr); gap:12px; }
@media (min-width:900px){ .an-kpis { grid-template-columns:repeat(4,1fr); } }
.an-kpi { position:relative; padding:18px 20px; }
.an-kpi-icon { position:absolute; top:16px; right:16px; display:flex; align-items:center; justify-content:center; width:30px; height:30px; border-radius:9px; background:var(--accent-soft); color:var(--accent); }
.an-kpi-label { font-size:11px; font-weight:600; color:var(--muted); }
.an-kpi-value { margin-top:10px; font:650 28px ui-monospace, Menlo, monospace; letter-spacing:-.02em; color:var(--text); }
.an-kpi .an-muted { margin-top:4px; }

.an-row { display:grid; grid-template-columns:1fr; gap:16px; margin-top:16px; }
@media (min-width:900px){
  .an-row { grid-template-columns:1fr 1fr; }
  .an-row-wide { grid-template-columns:1.4fr 1fr; }
}

.an-readout { flex-shrink:0; padding:4px 10px; border-radius:99px; background:var(--soft); font-size:11px; font-weight:600; color:var(--text); }
.an-readout:empty { display:none; }
.an-bars { display:flex; align-items:flex-end; gap:6px; height:200px; }
.an-bar-col { display:flex; flex:1; min-width:0; height:100%; flex-direction:column; align-items:center; gap:8px; }
.an-bar-track { display:flex; flex:1; width:100%; align-items:flex-end; justify-content:center; border-bottom:1px solid var(--line); }
.an-bar { width:100%; max-width:32px; border-radius:4px 4px 0 0; background:var(--accent); transition:opacity .15s ease; }
.an-tick { height:12px; font-size:10px; white-space:nowrap; color:var(--muted); }

.an-donut { display:flex; flex-wrap:wrap; align-items:center; justify-content:center; gap:20px 28px; }
.an-donut-svg { width:164px; height:164px; flex-shrink:0; }
.an-c-value { font:650 17px ui-monospace, Menlo, monospace; fill:var(--text); }
.an-c-label { font:500 8.5px ui-sans-serif, system-ui, sans-serif; fill:var(--muted); }
.an-legend { flex:1; min-width:170px; display:flex; flex-direction:column; gap:2px; }
.an-legend li { display:flex; align-items:center; gap:10px; padding:7px 8px; border-radius:8px; font-size:12px; transition:background .15s ease; }
.an-legend li.is-on { background:var(--soft); }
.an-legend i { width:9px; height:9px; flex-shrink:0; border-radius:3px; }
.an-legend-name { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--text); }
.an-legend b { font:600 11.5px ui-monospace, Menlo, monospace; color:var(--text); }
.an-legend em { width:34px; text-align:right; font-style:normal; font-size:11px; color:var(--muted); }

.an-sessions li { display:flex; align-items:center; gap:12px; padding:11px 0; border-bottom:1px solid var(--line); }
.an-sessions li:last-child { border-bottom:0; padding-bottom:0; }
.an-sessions li:first-child { padding-top:0; }
.an-sessions i { width:9px; height:9px; flex-shrink:0; border-radius:3px; }
.an-s-main { flex:1; min-width:0; }
.an-s-name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:12.5px; font-weight:600; color:var(--text); }
.an-s-main .an-muted { margin-top:2px; font-size:10.5px; }
.an-sessions b { flex-shrink:0; font:600 12px ui-monospace, Menlo, monospace; color:var(--accent); }
`;
