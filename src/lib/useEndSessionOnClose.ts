"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/**
 * Ends the running study session when the tab or browser is closed.
 * If the browser never gets the chance (crash, battery, phone kills the app),
 * the database job in close_stale_sessions.sql ends it instead.
 */
export function useEndSessionOnClose(running: boolean) {
  useEffect(() => {
    if (!running) return;
    if (!URL_ || !KEY) {
      console.error("Supabase URL or key not found; cannot end the session on close.");
      return;
    }

    const supabase = createClient();
    // Kept ready in advance: nothing can be awaited while the page is closing
    let auth: { userId: string; token: string } | null = null;
    const remember = (session: { user: { id: string }; access_token: string } | null) => {
      auth = session ? { userId: session.user.id, token: session.access_token } : null;
    };

    void supabase.auth.getSession().then(({ data }) => remember(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => remember(session));

    const end = (event: PageTransitionEvent) => {
      // persisted: the page is only being cached and may come back
      if (event.persisted || !auth) return;

      const body = JSON.stringify({ ended_at: new Date().toISOString(), end_type: "unexpected" });

      for (const table of ["global_study_sessions", "study_sessions"]) {
        // keepalive lets the request finish after the tab is gone
        void fetch(`${URL_}/rest/v1/${table}?user_id=eq.${auth.userId}&ended_at=is.null`, {
          method: "PATCH",
          keepalive: true,
          headers: {
            apikey: KEY,
            Authorization: `Bearer ${auth.token}`,
            "Content-Type": "application/json",
            Prefer: "return=minimal",
          },
          body,
        });
      }
    };

    window.addEventListener("pagehide", end);
    return () => {
      window.removeEventListener("pagehide", end);
      listener.subscription.unsubscribe();
    };
  }, [running]);
}
