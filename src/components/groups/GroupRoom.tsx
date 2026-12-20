"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, CalendarDays, ChartNoAxesColumn, ChevronLeft, ChevronRight, Copy,
  Crown, House, Loader2, LogOut, Megaphone, MessageCircle, RefreshCw,
  Settings, Share2, Trash2, UserPlus,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  Avatar, StudyLamp, dayStart, formatStudyTime, isLive, localDay, secondsBetween, shiftDay, tint,
  type Group, type Member, type StudySession,
} from "./shared";
import GroupChat from "./GroupChat";

const supabase = createClient();

type RoomTab = "home" | "attendance" | "rankings" | "chat" | "invite" | "settings";
type Range = "today" | "week" | "all";

type Props = {
  group: Group;
  members: Member[];
  /** Real member count from the database. Non-members cannot see the member list, so members.length is 0 for them. */
  memberCount: number;
  userId: string;
  isMember: boolean;
  busy: boolean;
  onBack: () => void;
  onJoin: () => void;
  onLeave: () => void;
  onDelete: () => void;
  onCopy: (code: string) => void;
  onRefresh: () => void;
};

// The parent renders this with key={group.id}, so state resets for every group.
export default function GroupRoom({
  group, members, memberCount, userId, isMember, busy,
  onBack, onJoin, onLeave, onDelete, onCopy, onRefresh,
}: Props) {
  const [tab, setTab] = useState<RoomTab>("home");
  // Recent sessions (last 8 days + anything still running) load and refresh all the time.
  // Older history loads once, and only when a screen really needs it.
  const [recent, setRecent] = useState<StudySession[]>([]);
  const [older, setOlder] = useState<StudySession[]>([]);
  const [olderState, setOlderState] = useState<"idle" | "loading" | "done" | "failed">("idle");
  const [sessionsError, setSessionsError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [range, setRange] = useState<Range>("today");
  const [unread, setUnread] = useState(0);

  const today = localDay(new Date(now));
  // null = follow today, so the attendance date moves on by itself after midnight
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const date = pickedDate ?? today;
  const pickDate = (day: string) => setPickedDate(day >= today ? null : day);

  const isOwner = group.created_by === userId;

  // Tick every second, but only while the tab is visible (a hidden tab needs no redraws)
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") setNow(Date.now());
    };
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  // Study time comes from global_study_sessions, the same table the Timer and
  // World pages use, so all three always show the same numbers.
  const memberKey = members.map(member => member.user_id).sort().join(",");
  const loadingRecent = useRef(false);
  const recentSeq = useRef(0);

  // Supabase returns at most 1000 rows at a time, so read page by page
  const fetchSessions = useCallback(async (recentSince: string | null) => {
    const ids = memberKey.split(",");
    const rows: StudySession[] = [];

    for (let from = 0; ; from += 1000) {
      let query = supabase
        .from("global_study_sessions")
        .select("id, user_id, started_at, ended_at")
        .in("user_id", ids);
      // Sessions still running, or finished after the cut-off (so a session that started
      // earlier but overlaps the window is still included)
      if (recentSince) query = query.or(`ended_at.is.null,ended_at.gte.${recentSince}`);

      const { data, error } = await query
        .order("started_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, from + 999);

      if (error) throw error;
      rows.push(...((data ?? []) as StudySession[]));
      if ((data?.length ?? 0) < 1000) break;
    }
    return rows;
  }, [memberKey]);

  const loadRecent = useCallback(async () => {
    if (loadingRecent.current) return;
    if (!memberKey) {
      setRecent([]);
      return;
    }
    loadingRecent.current = true;
    const seq = ++recentSeq.current;

    try {
      const since = new Date(dayStart(shiftDay(localDay(new Date()), -7))).toISOString();
      const rows = await fetchSessions(since);
      if (seq !== recentSeq.current) return;
      setRecent(rows);
      setSessionsError("");
    } catch (err: any) {
      console.error("Study sessions load error:", err?.code, err?.message);
      setSessionsError("Could not load study time.");
    } finally {
      loadingRecent.current = false;
    }
  }, [memberKey, fetchSessions]);

  useEffect(() => {
    loadRecent();

    // No realtime listener: it fired on every member's heartbeat. Poll instead,
    // and only while this tab is visible.
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") loadRecent();
    }, 30000);
    const onVisible = () => {
      if (document.visibilityState === "visible") loadRecent();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [group.id, memberKey, loadRecent]);

  // A different member list means the old history no longer matches
  useEffect(() => {
    setOlder([]);
    setOlderState("idle");
  }, [memberKey]);

  const loadOlder = useCallback(async () => {
    if (!memberKey) return;
    setOlderState("loading");
    try {
      setOlder(await fetchSessions(null));
      setOlderState("done");
    } catch (err: any) {
      console.error("Study history load error:", err?.code, err?.message);
      setSessionsError("Could not load study history.");
      setOlderState("failed");
    }
  }, [memberKey, fetchSessions]);

  // Recent rows are always the freshest, so they replace the same session from the old load
  const sessions = useMemo(() => {
    if (!older.length) return recent;
    const byId = new Map(older.map(s => [s.id, s]));
    for (const s of recent) byId.set(s.id, s);
    return [...byId.values()];
  }, [recent, older]);

  // Sessions grouped per member once, so the per-second redraw does not filter the whole list again
  const byUser = useMemo(() => {
    const map = new Map<string, StudySession[]>();
    for (const s of sessions) {
      const list = map.get(s.user_id);
      if (list) list.push(s);
      else map.set(s.user_id, [s]);
    }
    return map;
  }, [sessions]);

  function shareInvite() {
    const code = group.invite_code;
    if (!code) return;
    if (typeof navigator.share === "function") {
      navigator.share({
        title: `Join ${group.name} on Tapasya`,
        text: `Join my Tapasya study group ${group.name} with code ${code}`,
      }).catch(() => {});
    } else {
      onCopy(code);
    }
  }

  const timeFor = (memberId: string, from: number, to: number) => {
    let total = 0;
    for (const s of byUser.get(memberId) ?? []) total += secondsBetween(s, from, to, now);
    return total;
  };

  const goalSeconds = (group.goal_hours ?? 2) * 3600;

  const live = members.map(member => ({
    ...member,
    studying: (byUser.get(member.user_id) ?? []).some(s => isLive(s, now)),
    seconds: timeFor(member.user_id, dayStart(today), dayStart(shiftDay(today, 1))),
  })).sort((a, b) => Number(b.studying) - Number(a.studying) || b.seconds - a.seconds);

  const studyingCount = live.filter(m => m.studying).length;
  // Primitive string, so the memoised chat only re-renders when this really changes
  const studyingKey = live.filter(m => m.studying).map(m => m.user_id).sort().join(",");
  const groupToday = live.reduce((sum, m) => sum + m.seconds, 0);
  const goalDone = live.filter(m => m.seconds >= goalSeconds).length;

  const attendance = members.map(member => ({
    ...member,
    seconds: timeFor(member.user_id, dayStart(date), dayStart(shiftDay(date, 1))),
  })).sort((a, b) => b.seconds - a.seconds);
  const present = attendance.filter(row => row.seconds > 0).length;

  const rangeStart =
    range === "today" ? dayStart(today) :
    range === "week" ? dayStart(shiftDay(today, -6)) : 0;
  const rankings = members
    .map(member => ({ ...member, seconds: timeFor(member.user_id, rangeStart, now) }))
    .sort((a, b) => b.seconds - a.seconds);
  const best = rankings[0]?.seconds || 1;

  const tabs = [
    { id: "home", label: "Home", icon: House },
    // Members, study time and chat are only visible to people inside the group
    ...(isMember ? [
      { id: "attendance", label: "Attendance", icon: CalendarDays },
      { id: "rankings", label: "Rankings", icon: ChartNoAxesColumn },
      { id: "chat", label: "Chat", icon: MessageCircle },
      { id: "invite", label: "Invite", icon: UserPlus },
    ] : []),
    { id: "settings", label: "About", icon: Settings },
  ] as { id: RoomTab; label: string; icon: typeof House }[];

  // If the user leaves while on a members-only tab, fall back to Home
  const view: RoomTab = tabs.some(t => t.id === tab) ? tab : "home";

  // Old history is needed only for "All time" rankings or an attendance date older than the recent window
  const recentFrom = dayStart(shiftDay(today, -7));
  const needOlder = isMember && (
    (view === "rankings" && range === "all") ||
    (view === "attendance" && dayStart(date) < recentFrom)
  );
  useEffect(() => {
    if (needOlder && olderState === "idle") loadOlder();
  }, [needOlder, olderState, loadOlder]);
  const historyLoading = needOlder && (olderState === "idle" || olderState === "loading");
  const nameOf = (m: Member) => `@${m.username}${m.user_id === userId ? " · You" : ""}`;
  const full = group.max_members !== null && memberCount >= group.max_members;

  return (
    <div className="gp-stack">
      <div className="gp-card gp-hero" style={tint(group.category)}>
        <button type="button" className="gp-icon" onClick={onBack} aria-label="Back to groups"><ArrowLeft size={17} /></button>
        <span className="gp-badge">{group.name.charAt(0).toUpperCase()}</span>
        <div className="gp-grow">
          <h1 className="gp-title">{group.name}</h1>
          <p className="gp-sub">
            {group.category ?? "General"} · {group.is_public ? "Public" : "Private"} · {memberCount}/{group.max_members ?? "∞"} members
          </p>
        </div>
        {!isMember && (
          <button type="button" className="gp-primary" onClick={onJoin} disabled={busy || full}>
            {full ? "Group full" : "Join group"}
          </button>
        )}
      </div>

      <nav className="gp-card gp-tabs" aria-label="Group sections">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" className={view === id ? "is-active" : ""} aria-current={view === id ? "page" : undefined} onClick={() => setTab(id)}>
            <Icon size={16} />
            <span>{label}</span>
            {id === "chat" && unread > 0 && view !== "chat" && (
              <em className="gp-dot" aria-label={`${unread} unread messages`}>{unread > 9 ? "9+" : unread}</em>
            )}
          </button>
        ))}
      </nav>

      {sessionsError && view !== "chat" && <p className="gp-alert">{sessionsError}</p>}

      {!isMember && full && (
        <p className="gp-alert" role="alert">This group is full right now, so you can't join it.</p>
      )}

      {view === "home" && !isMember && (
        <div className="gp-card gp-blank">
          <h3 className="gp-heading">{full ? "This group is full" : "Join to see the study room"}</h3>
          <p>Members, study time and chat are visible to group members only.</p>
        </div>
      )}

      {view === "home" && isMember && (
        <>
          {group.description && (
            <button type="button" className="gp-card gp-notice" onClick={() => setTab("settings")}>
              <Megaphone size={16} />
              <span>{group.description}</span>
              <ChevronRight size={15} />
            </button>
          )}

          <div className="gp-stats">
            <div className="gp-card gp-stat"><p>Studying now</p><strong className="gp-green">{studyingCount}</strong></div>
            <div className="gp-card gp-stat"><p>Group time today</p><strong>{formatStudyTime(groupToday)}</strong></div>
            <div className="gp-card gp-stat"><p>{group.goal_hours ?? 2}h goal reached</p><strong>{goalDone}/{members.length}</strong></div>
          </div>

          <div className="gp-bar">
            <h2 className="gp-heading">Study room</h2>
            <button type="button" className="gp-icon" onClick={() => { onRefresh(); loadRecent(); if (olderState === "failed") setOlderState("idle"); }} aria-label="Refresh"><RefreshCw size={14} /></button>
          </div>

          <div className="gp-desks">
            {live.map(member => (
              <div key={member.user_id} className={`gp-card gp-desk ${member.studying ? "is-live" : ""} ${member.user_id === userId ? "is-me" : ""}`}>
                <StudyLamp active={member.studying} seconds={member.seconds} />
                <p className="gp-name">{nameOf(member)}</p>
                <p className="gp-time">{formatStudyTime(member.seconds)}</p>
                <div className="gp-meter"><span style={{ width: `${Math.min(100, (member.seconds / goalSeconds) * 100)}%` }} /></div>
                <span className={`gp-status ${member.studying ? "is-live" : ""}`}>{member.studying ? "Studying" : "Away"}</span>
              </div>
            ))}
          </div>
          {!members.length && <p className="gp-card gp-blank">No members yet.</p>}
          <p className="gp-hint">Lamp colour: green under 2h, yellow 2–4h, red 4h or more today.</p>
        </>
      )}

      {view === "attendance" && (
        <>
          <div className="gp-card gp-bar gp-pad">
            <button type="button" className="gp-icon" onClick={() => pickDate(shiftDay(date, -1))} aria-label="Previous day"><ChevronLeft size={16} /></button>
            <input type="date" className="gp-input gp-date" value={date} max={today} onChange={e => e.target.value && pickDate(e.target.value)} aria-label="Attendance date" />
            <button type="button" className="gp-icon" onClick={() => pickDate(shiftDay(date, 1))} disabled={date >= today} aria-label="Next day"><ChevronRight size={16} /></button>
          </div>
          {historyLoading ? (
            <div className="gp-card gp-blank" role="status" aria-label="Loading study history"><Loader2 size={20} className="gp-spin" /></div>
          ) : (<>
          <div className="gp-stats">
            <div className="gp-card gp-stat"><p>Present</p><strong className="gp-green">{present}</strong></div>
            <div className="gp-card gp-stat"><p>Not studied</p><strong>{members.length - present}</strong></div>
            <div className="gp-card gp-stat"><p>Attendance</p><strong>{members.length ? Math.round((present / members.length) * 100) : 0}%</strong></div>
          </div>
          <div className="gp-card gp-rows">
            {attendance.map(row => (
              <div key={row.user_id} className="gp-row">
                <Avatar name={row.username} />
                <p className="gp-grow gp-name">{nameOf(row)}</p>
                <span className="gp-time">{formatStudyTime(row.seconds)}</span>
                <span className={`gp-status ${row.seconds ? "is-live" : ""}`}>{row.seconds ? "Present" : "Absent"}</span>
              </div>
            ))}
            {!members.length && <p className="gp-blank">No group members found.</p>}
          </div>
          </>)}
          <p className="gp-hint">A member is present if they have recorded study time on the selected date.</p>
        </>
      )}

      {view === "rankings" && (
        <>
          <div className="gp-segment">
            {([["today", "Today"], ["week", "7 days"], ["all", "All time"]] as const).map(([id, label]) => (
              <button key={id} type="button" className={range === id ? "is-active" : ""} aria-pressed={range === id} onClick={() => setRange(id)}>{label}</button>
            ))}
          </div>
          {historyLoading ? (
            <div className="gp-card gp-blank" role="status" aria-label="Loading study history"><Loader2 size={20} className="gp-spin" /></div>
          ) : (
          <div className="gp-stack">
            {rankings.map((row, index) => (
              <div key={row.user_id} className={`gp-card gp-rank ${row.user_id === userId ? "is-me" : ""}`}>
                <span className={`gp-place ${row.seconds && index < 3 ? `is-${index + 1}` : ""}`}>
                  {index === 0 && row.seconds ? <Crown size={16} /> : index + 1}
                </span>
                <div className="gp-grow">
                  <p className="gp-name">{nameOf(row)}</p>
                  <div className="gp-meter"><span style={{ width: `${(row.seconds / best) * 100}%` }} /></div>
                </div>
                <span className="gp-time">{formatStudyTime(row.seconds)}</span>
              </div>
            ))}
            {!rankings.length && <p className="gp-card gp-blank">No rankings yet.</p>}
          </div>
          )}
        </>
      )}

      {/* Stays mounted (just hidden) so unread count, typing and presence keep working on other tabs */}
      {isMember && userId && (
        <div hidden={view !== "chat"}>
          <GroupChat
            groupId={group.id}
            userId={userId}
            isOwner={isOwner}
            active={view === "chat"}
            members={members}
            studyingKey={studyingKey}
            pinnedId={group.pinned_message_id ?? null}
            onUnread={setUnread}
            onRefreshGroup={onRefresh}
          />
        </div>
      )}

      {view === "invite" && (
        <div className="gp-card gp-pad gp-invite">
          <UserPlus size={26} />
          <h2 className="gp-heading">Invite your study partners</h2>
          <p className="gp-sub">Share this code with people you want in the group.</p>
          <code>{group.invite_code ?? "Unavailable"}</code>
          <div className="gp-actions">
            <button type="button" className="gp-ghost" disabled={!group.invite_code} onClick={() => group.invite_code && onCopy(group.invite_code)}><Copy size={14} /> Copy code</button>
            <button type="button" className="gp-primary" disabled={!group.invite_code} onClick={shareInvite}><Share2 size={14} /> Share invite</button>
          </div>
        </div>
      )}

      {view === "settings" && (
        <>
          <div className="gp-card gp-pad">
            <h2 className="gp-heading">Introduction / rules</h2>
            <p className="gp-about">{group.description || "No introduction added yet."}</p>
            <p className="gp-sub">
              Study goal: {group.goal_hours ?? 2} hours/day · Created {new Date(group.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
            </p>
          </div>
          {members.length > 0 && (
            <div className="gp-card gp-rows">
              {members.map(member => (
                <div key={member.user_id} className="gp-row">
                  <Avatar name={member.username} />
                  <p className="gp-grow gp-name">{nameOf(member)}</p>
                  <span className={`gp-status ${member.role === "owner" ? "is-owner" : ""}`}>{member.role === "owner" ? "Leader" : "Member"}</span>
                </div>
              ))}
            </div>
          )}
          {isMember && (
            <div className="gp-actions">
              {isOwner
                ? <button type="button" className="gp-ghost gp-danger" onClick={onDelete} disabled={busy}><Trash2 size={14} /> Delete group</button>
                : <button type="button" className="gp-ghost gp-danger" onClick={onLeave} disabled={busy}><LogOut size={14} /> Leave group</button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
