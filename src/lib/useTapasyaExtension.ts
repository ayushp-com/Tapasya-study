"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

type Timer = {
  ready: boolean;
  running: boolean;
  subject: string;
  startedAt: string | null;
};

/**
 * Talks to the Tapasya Focus browser extension: tells it whether the timer is
 * running, and saves the activity it recorded. Does nothing without the extension.
 */
export function useTapasyaExtension({ ready, running, subject, startedAt }: Timer) {
  useEffect(() => {
    if (!ready) return;
    let saving = false;
    let active = true;

    const send = (message: Record<string, unknown>) =>
      window.postMessage({ source: "tapasya-app", ...message }, window.location.origin);

    const report = async () => {
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      send({ type: "STATE", userId: data.session?.user.id ?? null, running, subject, startedAt });
    };

    const receive = async (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      if (event.data?.source !== "tapasya-ext" || event.data.type !== "ACTIVITY" || saving) return;
      saving = true;

      try {
        const { data } = await supabase.auth.getSession();
        const userId = data.session?.user.id;
        const rows = (event.data.items ?? []).filter((row: { user_id: string }) => row.user_id === userId);
        if (!rows.length) return;

        const { error } = await supabase.from("browsing_activity").upsert(rows, { onConflict: "id" });
        if (error) {
          console.warn("Could not save extension activity:", error.code, error.message);
          return;
        }
        send({
          type: "ACK",
          items: rows.map((row: { id: string; ended_at: string }) => ({ id: row.id, ended_at: row.ended_at })),
        });
      } finally {
        saving = false;
      }
    };

    window.addEventListener("message", receive);
    void report();
    const timer = window.setInterval(report, 5000);

    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("message", receive);
    };
  }, [ready, running, subject, startedAt]);
}
