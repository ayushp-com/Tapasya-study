"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { sessionEndMs, zonedDayStart, type TimedSession } from "@/lib/sessionTime";

const DAY = 24 * 60 * 60 * 1000;
const supabase = createClient();

// "2h 15m", "45m", or "" for less than a minute
export function formatStudy(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

// Studied milliseconds per date key ("YYYY-MM-DD") for the given days
export function useStudyHours(keys: string[]): Record<string, number> {
  const [hours, setHours] = useState<Record<string, number>>({});
  const range = keys.join(",");

  useEffect(() => {
    if (!range) return;
    let cancelled = false;

    const load = async () => {
      const { data: auth } = await supabase.auth.getSession();
      const userId = auth.session?.user.id;
      if (!userId) return;

      const days = range.split(",");

      // show the last saved numbers right away, then refresh from the server
      const cacheKey = `tapasya-study-hours:${userId}:${days[0]}`;
      try {
        const saved = localStorage.getItem(cacheKey);
        if (saved && !cancelled) setHours(JSON.parse(saved));
      } catch { /* cache is optional */ }
      // one extra day on each side covers time zones and sessions crossing midnight
      const from = new Date(Date.parse(days[0]) - 2 * DAY).toISOString();
      const to = new Date(Date.parse(days[days.length - 1]) + 2 * DAY).toISOString();
      const query = (table: string, columns: string) =>
        supabase.from(table).select(columns).eq("user_id", userId)
          .gte("started_at", from).lt("started_at", to)
          .order("started_at", { ascending: false }).limit(1000);

      const [profile, current, legacy] = await Promise.all([
        supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle(),
        query("global_study_sessions", "started_at, ended_at, last_heartbeat_at"),
        query("study_sessions", "started_at, ended_at"),
      ]);
      if (current.error) {
        console.error("Could not load study hours:", current.error);
        // stop the loading wave; keep cached numbers if there are any
        if (!cancelled) setHours(old => days[0] in old ? old : Object.fromEntries(days.map(d => [d, 0])));
        return;
      }
      if (cancelled) return;

      const now = Date.now();
      const rows = [
        ...((current.data ?? []) as unknown as TimedSession[]),
        // old group log: only finished rows can be trusted
        ...((legacy.data ?? []) as unknown as TimedSession[]).filter(s => s.ended_at),
      ];

      // Merge overlapping intervals, so a session saved in both tables counts once
      const merged: [number, number][] = [];
      rows
        .map(s => [Date.parse(s.started_at), Math.min(sessionEndMs(s, now), now)] as [number, number])
        .sort((a, b) => a[0] - b[0])
        .forEach(([start, end]) => {
          const last = merged[merged.length - 1];
          if (last && start <= last[1]) last[1] = Math.max(last[1], end);
          else merged.push([start, end]);
        });

      const zone = profile.data?.timezone;
      const totals: Record<string, number> = {};
      days.forEach(key => {
        const dayStart = zonedDayStart(Date.parse(`${key}T12:00:00Z`), zone);
        const dayEnd = zonedDayStart(dayStart + 30 * 60 * 60 * 1000, zone);
        totals[key] = merged.reduce(
          (sum, [s, e]) => sum + Math.max(0, Math.min(e, dayEnd) - Math.max(s, dayStart)), 0);
      });
      setHours(totals);
      try { localStorage.setItem(cacheKey, JSON.stringify(totals)); } catch { /* cache is optional */ }
    };

    void load();
    const timer = window.setInterval(load, 60000); // keeps a running session up to date
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [range]);

  return hours;
}
