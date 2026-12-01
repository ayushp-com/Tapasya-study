"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft, CalendarDays, ChartNoAxesColumn, ChevronLeft, ChevronRight, Copy,
  Crown, House, Loader2, LogOut, Megaphone, MessageCircle, RefreshCw, Send,
  Settings, Share2, Smile, Trash2, UserPlus, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  Avatar, StudyLamp, dayStart, formatStudyTime, isLive, localDay, secondsBetween, shiftDay, tint,
  type Group, type GroupMessage, type Member, type StudySession,
} from "./shared";

// A small, hand-picked static sticker pack for Tapasya.
// Sticker messages are stored as a marker in the existing content column,
// so this works with the current group_messages table (no migration needed).
const CHAT_STICKERS = [
  { id: "focus", emoji: "🎯", label: "Locked in" },
  { id: "books", emoji: "📚", label: "Book stack" },
  { id: "coffee", emoji: "☕", label: "Coffee break" },
  { id: "fire", emoji: "🔥", label: "On fire" },
  { id: "brain", emoji: "🧠", label: "Big brain" },
  { id: "rocket", emoji: "🚀", label: "Let's go" },
  { id: "trophy", emoji: "🏆", label: "W moment" },
  { id: "muscle", emoji: "💪", label: "You got this" },
  { id: "owl", emoji: "🦉", label: "Night owl" },
  { id: "sleep", emoji: "😴", label: "Need sleep" },
  { id: "mindblown", emoji: "🤯", label: "Mind blown" },
  { id: "salute", emoji: "🫡", label: "Respect" },
  { id: "love", emoji: "🫶", label: "Good vibes" },
  { id: "cry", emoji: "🥲", label: "Pain" },
  { id: "check", emoji: "✅", label: "Done" },
  { id: "clap", emoji: "👏", label: "Well done" },
];

const STICKER_PREFIX = "[[tapasya-sticker:";
const getSticker = (content: string) => {
  const match = content.match(/^\[\[tapasya-sticker:([a-z0-9_-]+)\]\]$/);
  return match ? CHAT_STICKERS.find(sticker => sticker.id === match[1]) ?? null : null;
};

const supabase = createClient();

type RoomTab = "home" | "attendance" | "rankings" | "chat" | "invite" | "settings";
type Range = "today" | "week" | "all";

type Props = {
  group: Group;
  members: Member[];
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
  group, members, userId, isMember, busy,
  onBack, onJoin, onLeave, onDelete, onCopy, onRefresh,
}: Props) {
  const [tab, setTab] = useState<RoomTab>("home");
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [sessionsError, setSessionsError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [date, setDate] = useState(() => localDay(new Date()));
  const [range, setRange] = useState<Range>("today");

  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [showStickers, setShowStickers] = useState(false);
  const [chatError, setChatError] = useState("");
  const chatRef = useRef<HTMLDivElement>(null);

  const isOwner = group.created_by === userId;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Study time comes from global_study_sessions, the same table the Timer and
  // World pages use, so all three always show the same numbers.
  const memberKey = members.map(member => member.user_id).sort().join(",");
  const loadingSessions = useRef(false);

  const loadSessions = useCallback(async () => {
    if (loadingSessions.current) return;
    if (!memberKey) {
      setSessions([]);
      return;
    }
    loadingSessions.current = true;
    const rows: StudySession[] = [];

    try {
      // Supabase returns at most 1000 rows at a time
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from("global_study_sessions")
          .select("id, user_id, started_at, ended_at")
          .in("user_id", memberKey.split(","))
          .order("started_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, from + 999);

        if (error) {
          console.error("Study sessions load error:", error.code, error.message);
          setSessionsError("Could not load study time.");
          return;
        }
        rows.push(...((data ?? []) as StudySession[]));
        if ((data?.length ?? 0) < 1000) break;
      }

      setSessions(rows);
      setSessionsError("");
    } finally {
      loadingSessions.current = false;
    }
  }, [memberKey]);

  useEffect(() => {
    loadSessions();

    // Realtime updates when a member starts/stops studying.
    const ids = memberKey.split(",");
    const channel = memberKey && ids.length <= 100
      ? supabase
          .channel(`group-study-${group.id}`)
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "global_study_sessions", filter: `user_id=in.(${memberKey})` },
            () => loadSessions()
          )
          .subscribe()
      : null;

    // Fallback polling in case Realtime is not enabled.
    const timer = window.setInterval(loadSessions, 10000);

    return () => {
      window.clearInterval(timer);
      if (channel) supabase.removeChannel(channel);
    };
  }, [group.id, memberKey, loadSessions]);

  const loadMessages = useCallback(async () => {
    const { data, error } = await supabase
      .from("group_messages")
      .select("id, group_id, user_id, content, created_at")
      .eq("group_id", group.id)
      .order("created_at", { ascending: false })
      .limit(150);

    if (error) {
      setChatError(error.message);
      return;
    }

    const rows = data ?? [];
    const ids = [...new Set(rows.map((row: any) => row.user_id))];
    const names: Record<string, string> = {};

    if (ids.length) {
      const { data: profiles, error: profileError } = await supabase
        .from("profiles")
        .select("id, username")
        .in("id", ids);

      if (profileError) {
        setChatError(profileError.message);
        return;
      }
      for (const profile of profiles ?? []) names[profile.id] = profile.username ?? "student";
    }

    setMessages(rows.slice().reverse().map((row: any) => ({ ...row, username: names[row.user_id] ?? "student" })));
    setChatError("");
  }, [group.id]);

  useEffect(() => {
    if (!isMember || tab !== "chat") return;
    loadMessages();

    const channel = supabase
      .channel(`group-chat-${group.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "group_messages", filter: `group_id=eq.${group.id}` },
        () => loadMessages()
      )
      .subscribe();
    const fallback = window.setInterval(loadMessages, 8000);

    return () => {
      window.clearInterval(fallback);
      supabase.removeChannel(channel);
    };
  }, [group.id, isMember, tab, loadMessages]);

  // Jump to the newest message when chat opens or a new one arrives
  const lastMessageId = messages[messages.length - 1]?.id;
  useEffect(() => {
    const box = chatRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [lastMessageId, tab, showStickers]);

  async function send(content: string) {
    if (!content || !userId || sending) return false;
    setSending(true);
    setChatError("");

    const { error } = await supabase.from("group_messages").insert({
      group_id: group.id,
      user_id: userId,
      content,
    });

    if (error) setChatError(error.message);
    else await loadMessages();

    setSending(false);
    return !error;
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    const content = draft.trim();
    if (await send(content)) setDraft(current => (current.trim() === content ? "" : current));
  }

  async function sendSticker(id: string) {
    if (await send(`${STICKER_PREFIX}${id}]]`)) setShowStickers(false);
  }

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

  const timeFor = (memberId: string, from: number, to: number) =>
    sessions
      .filter(s => s.user_id === memberId)
      .reduce((total, s) => total + secondsBetween(s, from, to, now), 0);

  const today = localDay(new Date(now));
  const goalSeconds = (group.goal_hours ?? 2) * 3600;

  const live = members.map(member => ({
    ...member,
    studying: sessions.some(s => s.user_id === member.user_id && isLive(s, now)),
    seconds: timeFor(member.user_id, dayStart(today), dayStart(shiftDay(today, 1))),
  })).sort((a, b) => Number(b.studying) - Number(a.studying) || b.seconds - a.seconds);

  const studyingCount = live.filter(m => m.studying).length;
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
    { id: "attendance", label: "Attendance", icon: CalendarDays },
    { id: "rankings", label: "Rankings", icon: ChartNoAxesColumn },
    ...(isMember ? [
      { id: "chat", label: "Chat", icon: MessageCircle },
      { id: "invite", label: "Invite", icon: UserPlus },
    ] : []),
    { id: "settings", label: "About", icon: Settings },
  ] as { id: RoomTab; label: string; icon: typeof House }[];

  // If the user leaves while on a members-only tab, fall back to Home
  const view: RoomTab = tabs.some(t => t.id === tab) ? tab : "home";
  const nameOf = (m: Member) => `@${m.username}${m.user_id === userId ? " · You" : ""}`;
  const full = group.max_members !== null && members.length >= group.max_members;

  return (
    <div className="gp-stack">
      <div className="gp-card gp-hero" style={tint(group.category)}>
        <button type="button" className="gp-icon" onClick={onBack} aria-label="Back to groups"><ArrowLeft size={17} /></button>
        <span className="gp-badge">{group.name.charAt(0).toUpperCase()}</span>
        <div className="gp-grow">
          <h1 className="gp-title">{group.name}</h1>
          <p className="gp-sub">
            {group.category ?? "General"} · {group.is_public ? "Public" : "Private"} · {members.length}/{group.max_members ?? "∞"} members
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
          </button>
        ))}
      </nav>

      {sessionsError && view !== "chat" && <p className="gp-alert">{sessionsError}</p>}

      {view === "home" && (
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
            <button type="button" className="gp-icon" onClick={() => { onRefresh(); loadSessions(); }} aria-label="Refresh"><RefreshCw size={14} /></button>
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
            <button type="button" className="gp-icon" onClick={() => setDate(shiftDay(date, -1))} aria-label="Previous day"><ChevronLeft size={16} /></button>
            <input type="date" className="gp-input gp-date" value={date} max={today} onChange={e => e.target.value && setDate(e.target.value)} aria-label="Attendance date" />
            <button type="button" className="gp-icon" onClick={() => setDate(shiftDay(date, 1))} disabled={date >= today} aria-label="Next day"><ChevronRight size={16} /></button>
          </div>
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
        </>
      )}

      {view === "chat" && (
        <div className="gp-card gp-chat">
          <div className="gp-bar">
            <p className="gp-sub">Messages are visible to group members</p>
            <button type="button" className="gp-icon" onClick={loadMessages} aria-label="Refresh chat"><RefreshCw size={14} /></button>
          </div>
          {chatError && <p className="gp-alert">{chatError}</p>}

          <div className="gp-messages" ref={chatRef}>
            {messages.map(message => {
              const sticker = getSticker(message.content);
              const mine = message.user_id === userId;
              return (
                <div key={message.id} className={`gp-msg ${mine ? "is-mine" : ""}`}>
                  {!mine && <Avatar name={message.username} />}
                  <div className={`gp-bubble ${sticker ? "is-sticker" : ""}`}>
                    {!mine && <p className="gp-from">@{message.username}</p>}
                    {sticker
                      ? <span role="img" aria-label={sticker.label} className="gp-sticker">{sticker.emoji}</span>
                      : <p className="gp-text">{message.content}</p>}
                    <p className="gp-stamp">
                      {new Date(message.created_at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
              );
            })}
            {!messages.length && <p className="gp-blank">No messages yet. Say hello 👋</p>}
          </div>

          {showStickers && (
            <div className="gp-stickers">
              {CHAT_STICKERS.map(sticker => (
                <button key={sticker.id} type="button" disabled={sending} onClick={() => sendSticker(sticker.id)} title={sticker.label}>
                  <span>{sticker.emoji}</span>
                  <small>{sticker.label}</small>
                </button>
              ))}
            </div>
          )}

          <form onSubmit={sendMessage} className="gp-compose">
            <button type="button" className="gp-icon gp-big" onClick={() => setShowStickers(v => !v)} aria-label={showStickers ? "Close stickers" : "Open stickers"} aria-expanded={showStickers}>
              {showStickers ? <X size={18} /> : <Smile size={18} />}
            </button>
            <input className="gp-input gp-grow" value={draft} onChange={e => setDraft(e.target.value)} maxLength={1000} placeholder="Write a message..." aria-label="Message" />
            <button type="submit" className="gp-primary gp-big" disabled={!draft.trim() || sending} aria-label="Send message">
              {sending ? <Loader2 size={16} className="gp-spin" /> : <Send size={16} />}
            </button>
          </form>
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
          <div className="gp-card gp-rows">
            {members.map(member => (
              <div key={member.user_id} className="gp-row">
                <Avatar name={member.username} />
                <p className="gp-grow gp-name">{nameOf(member)}</p>
                <span className={`gp-status ${member.role === "owner" ? "is-owner" : ""}`}>{member.role === "owner" ? "Leader" : "Member"}</span>
              </div>
            ))}
          </div>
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
