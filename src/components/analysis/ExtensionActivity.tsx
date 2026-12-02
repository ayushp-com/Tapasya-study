"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import "./extension.css";

const supabase = createClient();

type Category = "study" | "distraction" | "neutral" | "away";
type Row = {
  id: string;
  subject: string | null;
  domain: string;
  title: string;
  channel: string;
  video_id: string;
  category: Category;
  started_at: string;
  seconds: number;
  blocked?: boolean; // a page closed by strict mode
};

type Item = { key: string; name: string; detail: string; category: Category; seconds: number };

type Props = { range: "today" | "7d" | "30d"; refreshKey: number };

const NAMES: Record<Category, string> = {
  study: "Study", distraction: "Distraction", neutral: "Neutral", away: "Away from browser",
};

const duration = (total: number) => {
  if (total < 60) return `${total}s`;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
};

// Adds up rows that share a key, biggest first
function group(rows: Row[], describe: (row: Row) => Omit<Item, "seconds">): Item[] {
  const items = new Map<string, Item>();
  for (const row of rows) {
    const next = describe(row);
    const item = items.get(next.key) ?? { ...next, seconds: 0 };
    item.seconds += row.seconds;
    item.detail ||= next.detail;
    items.set(next.key, item);
  }
  return [...items.values()].sort((a, b) => b.seconds - a.seconds);
}

function List({ title, hint, items, empty }: { title: string; hint: string; items: Item[]; empty: string }) {
  const [all, setAll] = useState(false);
  const top = items[0]?.seconds || 1;

  return (
    <div className="tx-card">
      <h3>{title}</h3>
      <p className="tx-muted">{hint}</p>
      {items.slice(0, all ? 100 : 6).map(item => (
        <div key={item.key} className={`tx-item is-${item.category}`}>
          <div className="tx-line">
            <span className="tx-name" title={item.name}>{item.name}</span>
            <b>{duration(item.seconds)}</b>
          </div>
          <div className="tx-meter"><span style={{ width: `${(item.seconds / top) * 100}%` }} /></div>
          <p className="tx-muted">{item.detail || NAMES[item.category]}</p>
        </div>
      ))}
      {!items.length && <p className="tx-blank">{empty}</p>}
      {items.length > 6 && (
        <button type="button" className="tx-link" onClick={() => setAll(!all)}>
          {all ? "Show less" : `Show all ${items.length}`}
        </button>
      )}
    </div>
  );
}

export default function ExtensionActivity({ range, refreshKey }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data: auth } = await supabase.auth.getSession();
    const userId = auth.session?.user.id;
    if (!userId) return setLoading(false);

    const start = new Date();
    start.setHours(0, 0, 0, 0);
    if (range !== "today") start.setDate(start.getDate() - (range === "7d" ? 6 : 29));

    const found: Row[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from("browsing_activity")
        .select("*")
        .eq("user_id", userId)
        .gte("started_at", start.toISOString())
        .order("started_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, from + 999);

      if (error) {
        console.warn("Could not load extension activity:", error.code, error.message);
        setError(`Could not load browsing activity: ${error.message}`);
        return setLoading(false);
      }
      found.push(...((data ?? []) as Row[]));
      if ((data?.length ?? 0) < 1000) break;
    }

    setRows(found);
    setError("");
    setLoading(false);
  }, [range]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(load, 20000);
    return () => window.clearInterval(timer);
  }, [load, refreshKey]);

  async function clearAll() {
    if (!window.confirm("Delete all browsing activity saved by the extension? This cannot be undone.")) return;
    const { data: auth } = await supabase.auth.getSession();
    if (!auth.session) return;
    const { error } = await supabase.from("browsing_activity").delete().eq("user_id", auth.session.user.id);
    if (error) setError(`Could not delete: ${error.message}`);
    else await load();
  }

  // Strict mode closures are stored as zero-second rows. They are counted, not listed.
  const timed = rows.filter(row => !row.blocked);
  const closed = rows.length - timed.length;

  const total = (category: Category) =>
    timed.reduce((sum, row) => (row.category === category ? sum + row.seconds : sum), 0);
  const totals = { study: total("study"), distraction: total("distraction"), neutral: total("neutral"), away: total("away") };
  const inBrowser = totals.study + totals.distraction + totals.neutral;
  const all = inBrowser + totals.away;
  const focus = inBrowser ? Math.round((totals.study / inBrowser) * 100) : 0;

  const online = timed.filter(row => row.category !== "away");
  const sites = group(online, row => ({
    key: `${row.domain}|${row.category}`, name: row.domain, detail: NAMES[row.category], category: row.category,
  }));
  const studied = group(timed.filter(row => row.category === "study" && row.title), row => ({
    key: row.video_id || `${row.domain}|${row.title}`,
    name: row.title,
    detail: [row.channel || row.domain, row.subject].filter(Boolean).join(" · "),
    category: row.category,
  }));
  const distractions = group(timed.filter(row => row.category === "distraction"), row => ({
    key: row.video_id || row.domain,
    name: row.title || row.domain,
    detail: row.title ? row.channel || row.domain : "While your timer was running",
    category: row.category,
  }));

  return (
    <div className="tx">
      <div className="tx-head">
        <div>
          <h2>Where your session time went</h2>
          <p className="tx-muted">From the Tapasya Focus extension, only while your timer runs. Visible only to you.</p>
        </div>
        {rows.length > 0 && <button type="button" className="tx-link" onClick={clearAll}>Delete data</button>}
      </div>

      {error ? (
        <p className="tx-card tx-blank" role="alert">{error}</p>
      ) : loading ? (
        <p className="tx-card tx-blank">Loading browsing activity…</p>
      ) : !rows.length ? (
        <p className="tx-card tx-blank">No activity yet. Install the Tapasya Focus extension, keep this site open and start a timer.</p>
      ) : (
        <>
          <div className="tx-card">
            <div className="tx-stats">
              {(Object.keys(NAMES) as Category[]).map(category => (
                <div key={category} className={`is-${category}`}>
                  <p className="tx-muted"><i /> {NAMES[category]}</p>
                  <strong>{duration(totals[category])}</strong>
                </div>
              ))}
              <div>
                <p className="tx-muted">Focus score</p>
                <strong>{inBrowser ? `${focus}%` : "–"}</strong>
              </div>
              <div className="is-distraction">
                <p className="tx-muted"><i /> Closed by strict mode</p>
                <strong>{closed}</strong>
              </div>
            </div>
            <div className="tx-split" aria-hidden="true">
              {(Object.keys(NAMES) as Category[]).map(category => (
                <span key={category} className={`is-${category}`} style={{ width: `${all ? (totals[category] / all) * 100 : 0}%` }} />
              ))}
            </div>
            <p className="tx-muted">Focus score is study time as a share of time spent in the browser.</p>
          </div>

          <div className="tx-grid">
            <List title="Lectures and study pages" hint="What you studied, and for how long" items={studied} empty="No lectures or study pages recorded." />
            <List title="Distractions" hint="Time lost to distracting pages" items={distractions} empty="No distractions. Well done!" />
          </div>
          <List title="Websites used" hint="All websites in this period" items={sites} empty="No websites recorded." />
        </>
      )}
    </div>
  );
}
