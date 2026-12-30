"use client";

import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  ArrowDown, Copy, CornerUpLeft, Loader2, Pencil, Pin, PinOff, RefreshCw, Send, Smile, Trash2, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { usePolling } from "@/lib/usePolling";
import { Avatar, localDay, type Member } from "./shared";
import {
  QUICK_REACTIONS, STICKERS, STICKER_PREFIX, dayLabel, getSticker, groupReactions, mergeLatest,
  mergeReactions, previewOf, sameGroup, sameReaction, sortMessages, timeLabel, tokenize, uid,
  type ChatMessage, type Reaction, type Snippet,
} from "./chat-utils";

const supabase = createClient();

const PAGE = 50;
const MAX_LEN = 1000;
const MSG_COLS = "id, group_id, user_id, content, created_at, reply_to, edited_at";
const isTouch = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

type Props = {
  groupId: string;
  userId: string;
  isOwner: boolean;
  /** true while the Chat tab is visible. The component stays mounted so unread + presence keep working. */
  active: boolean;
  members: Member[];
  /** comma separated ids of members who are studying right now */
  studyingKey: string;
  pinnedId: string | null;
  onUnread: (count: number) => void;
  onRefreshGroup: () => void;
};

function GroupChat({ groupId, userId, isOwner, active, members, studyingKey, pinnedId, onUnread, onRefreshGroup }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [lookup, setLookup] = useState<Record<string, Snippet>>({});
  const [extraNames, setExtraNames] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");

  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showStickers, setShowStickers] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);

  const [away, setAway] = useState(false);
  const [newBelow, setNewBelow] = useState(0);
  const [typing, setTyping] = useState<Record<string, number>>({});
  const [online, setOnline] = useState<string[]>([]);

  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stickRef = useRef(true);                 // is the user at the bottom?
  const restoreRef = useRef<number | null>(null); // keeps scroll position after "Load earlier"
  const channelRef = useRef<RealtimeChannel | null>(null);
  const subscribedRef = useRef(false);
  const lastTypingSent = useRef(0);
  const activeRef = useRef(active);
  const unreadRef = useRef(0);
  const onUnreadRef = useRef(onUnread);
  const messagesRef = useRef<ChatMessage[]>([]);
  const askedNames = useRef(new Set<string>());
  const askedSnippets = useRef(new Set<string>());

  onUnreadRef.current = onUnread;
  messagesRef.current = messages;

  // ---------- Names ----------
  const memberNames = useMemo(
    () => Object.fromEntries(members.map(m => [m.user_id, m.username])) as Record<string, string>,
    [members]
  );
  const memberNamesRef = useRef(memberNames);
  memberNamesRef.current = memberNames;

  const nameOf = useCallback((id: string) => memberNames[id] ?? extraNames[id] ?? "student", [memberNames, extraNames]);
  const myName = memberNames[userId] ?? "";
  const memberLower = useMemo(() => new Set(members.map(m => m.username.toLowerCase())), [members]);
  const studying = useMemo(() => new Set(studyingKey ? studyingKey.split(",") : []), [studyingKey]);

  // Authors who are no longer members still need a name
  const resolveNames = useCallback(async (ids: string[]) => {
    const missing = [...new Set(ids)].filter(id => id && !memberNamesRef.current[id] && !askedNames.current.has(id));
    if (!missing.length) return;
    missing.forEach(id => askedNames.current.add(id));

    const { data } = await supabase.from("profiles").select("id, username").in("id", missing);
    if (!data?.length) return;
    setExtraNames(cur => {
      const next = { ...cur };
      for (const p of data) next[p.id] = p.username ?? "student";
      return next;
    });
  }, []);

  // Reply targets / the pinned message may be older than the loaded page
  const ensureSnippets = useCallback(async (ids: string[]) => {
    const missing = [...new Set(ids)].filter(id => id && !askedSnippets.current.has(id));
    if (!missing.length) return;
    missing.forEach(id => askedSnippets.current.add(id));

    const { data } = await supabase.from("group_messages").select("id, user_id, content").in("id", missing);
    if (!data?.length) return;
    setLookup(cur => {
      const next = { ...cur };
      for (const r of data) next[r.id] = { user_id: r.user_id, content: r.content };
      return next;
    });
    resolveNames(data.map(r => r.user_id));
  }, [resolveNames]);

  const absorb = useCallback((rows: ChatMessage[]) => {
    resolveNames(rows.map(r => r.user_id));
    const have = new Set(rows.map(r => r.id));
    ensureSnippets(rows.map(r => r.reply_to).filter((id): id is string => !!id && !have.has(id)));
  }, [resolveNames, ensureSnippets]);

  // ---------- Loading ----------
  const fetchPage = useCallback(async (before?: string) => {
    let query = supabase.from("group_messages").select(MSG_COLS).eq("group_id", groupId);
    if (before) query = query.lt("created_at", before);
    const { data, error: err } = await query.order("created_at", { ascending: false }).limit(PAGE);
    if (err) throw err;

    const rows = ((data ?? []) as ChatMessage[]).slice().reverse();
    let reacts: Reaction[] = [];
    if (rows.length) {
      const { data: rd } = await supabase
        .from("group_message_reactions")
        .select("message_id, user_id, emoji")
        .in("message_id", rows.map(r => r.id));
      reacts = (rd ?? []) as Reaction[];
    }
    absorb(rows);
    return { rows, reacts, full: rows.length === PAGE };
  }, [groupId, absorb]);

  const syncLatest = useCallback(async (initial = false) => {
    try {
      const { rows, reacts, full } = await fetchPage();
      setMessages(cur => mergeLatest(cur, rows, full));
      setReactions(cur => mergeReactions(cur, reacts, rows.map(r => r.id)));
      if (initial) {
        stickRef.current = true;
        setHasMore(full);
      }
      setError("");
    } catch (err: any) {
      setError(err.message ?? "Could not load chat.");
    } finally {
      if (initial) setLoading(false);
    }
  }, [fetchPage]);

  async function loadOlder() {
    const oldest = messages[0];
    if (!oldest || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const { rows, reacts, full } = await fetchPage(oldest.created_at);
      const box = boxRef.current;
      restoreRef.current = box ? box.scrollHeight - box.scrollTop : null;
      setMessages(cur => {
        const ids = new Set(cur.map(m => m.id));
        return [...rows.filter(r => !ids.has(r.id)), ...cur];
      });
      setReactions(cur => mergeReactions(cur, reacts, rows.map(r => r.id)));
      setHasMore(full);
    } catch (err: any) {
      setError(err.message ?? "Could not load earlier messages.");
    } finally {
      setLoadingOlder(false);
    }
  }

  // ---------- Realtime (messages, reactions, typing, presence) ----------
  useEffect(() => {
    syncLatest(true);

    const channel = supabase.channel(`group-chat-${groupId}`, { config: { presence: { key: userId } } });
    channelRef.current = channel;
    let first = true;

    const msgFilter = { schema: "public", table: "group_messages", filter: `group_id=eq.${groupId}` } as const;
    const reactFilter = { schema: "public", table: "group_message_reactions", filter: `group_id=eq.${groupId}` } as const;

    channel
      .on("postgres_changes", { event: "INSERT", ...msgFilter }, payload => {
        const row = payload.new as ChatMessage;
        const exists = messagesRef.current.some(m => m.id === row.id);
        resolveNames([row.user_id]);
        if (row.reply_to) ensureSnippets([row.reply_to]);

        setMessages(cur => {
          const i = cur.findIndex(m => m.id === row.id);
          if (i >= 0) {
            const next = cur.slice();
            next[i] = row; // server copy replaces our optimistic one
            return next;
          }
          return sortMessages([...cur, row]);
        });

        if (row.user_id !== userId && !exists) {
          setTyping(cur => {
            const { [row.user_id]: _gone, ...rest } = cur;
            return rest;
          });
          if (!activeRef.current) {
            unreadRef.current += 1;
            onUnreadRef.current(unreadRef.current);
          } else if (!stickRef.current) {
            setNewBelow(n => n + 1);
          }
        }
      })
      .on("postgres_changes", { event: "UPDATE", ...msgFilter }, payload => {
        const row = payload.new as ChatMessage;
        setMessages(cur => cur.map(m => (m.id === row.id ? { ...m, content: row.content, edited_at: row.edited_at } : m)));
      })
      .on("postgres_changes", { event: "DELETE", ...msgFilter }, payload => {
        const id = (payload.old as { id?: string }).id;
        if (!id) return;
        setMessages(cur => cur.filter(m => m.id !== id));
        setReactions(cur => cur.filter(r => r.message_id !== id));
        setReplyTo(cur => (cur?.id === id ? null : cur));
        setSelectedId(cur => (cur === id ? null : cur));
      })
      .on("postgres_changes", { event: "INSERT", ...reactFilter }, payload => {
        const r = payload.new as Reaction;
        const entry = { message_id: r.message_id, user_id: r.user_id, emoji: r.emoji };
        setReactions(cur => (cur.some(x => sameReaction(x, entry)) ? cur : [...cur, entry]));
      })
      .on("postgres_changes", { event: "DELETE", ...reactFilter }, payload => {
        const r = payload.old as Partial<Reaction>;
        if (!r.message_id || !r.user_id || !r.emoji) return;
        const entry = { message_id: r.message_id, user_id: r.user_id, emoji: r.emoji };
        setReactions(cur => cur.filter(x => !sameReaction(x, entry)));
      })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const id = payload?.user_id as string | undefined;
        if (!id || id === userId) return;
        resolveNames([id]);
        setTyping(cur => ({ ...cur, [id]: Date.now() }));
      })
      .on("presence", { event: "sync" }, () => setOnline(Object.keys(channel.presenceState())))
      .subscribe(async status => {
        if (status === "SUBSCRIBED") {
          subscribedRef.current = true;
          await channel.track({ user_id: userId });
          if (!first) syncLatest(); // catch up after a reconnect
          first = false;
        } else {
          subscribedRef.current = false;
        }
      });

    return () => {
      subscribedRef.current = false;
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [groupId, userId, syncLatest, resolveNames, ensureSnippets]);

  // Safety net only: realtime does the real work, and a reconnect already catches up.
  // Checked every 90 seconds, only while the chat tab is open, the browser tab is visible and
  // the person is active. Coming back to the window checks once right away.
  usePolling(() => { if (activeRef.current) void syncLatest(); }, 90_000, { immediate: false, minGapMs: 15_000 });

  useEffect(() => {
    if (pinnedId) ensureSnippets([pinnedId]);
  }, [pinnedId, ensureSnippets]);

  // Forget typing users after 4s without a signal
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTyping(cur => {
        const cutoff = Date.now() - 4000;
        const entries = Object.entries(cur);
        const live = entries.filter(([, at]) => at > cutoff);
        return live.length === entries.length ? cur : Object.fromEntries(live);
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // ---------- Tab becomes visible: open at the latest message, clear unread ----------
  useLayoutEffect(() => {
    activeRef.current = active;
    if (!active) return;
    stickRef.current = true;
    unreadRef.current = 0;
    onUnreadRef.current(0);
    setAway(false);
    setNewBelow(0);
  }, [active]);

  const typingNames = Object.keys(typing).filter(id => id !== userId).map(nameOf);

  // ---------- Scrolling ----------
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box || !active) return;
    if (restoreRef.current !== null) {
      box.scrollTop = box.scrollHeight - restoreRef.current;
      restoreRef.current = null;
      return;
    }
    if (stickRef.current) box.scrollTop = box.scrollHeight;
  }, [messages, reactions, active, showStickers, replyTo, editingId, selectedId, typingNames.length]);

  // Auto-growing textarea
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el || !active) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [draft, active]);

  function onScroll() {
    const box = boxRef.current;
    if (!box) return;
    const stuck = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    stickRef.current = stuck;
    setAway(!stuck);
    if (stuck) setNewBelow(0);
  }

  function jumpToLatest() {
    const box = boxRef.current;
    if (!box) return;
    stickRef.current = true;
    box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
    setNewBelow(0);
  }

  function jumpTo(id: string) {
    const el = document.getElementById(`gpmsg-${id}`);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.add("is-flash");
    window.setTimeout(() => el.classList.remove("is-flash"), 1400);
  }

  // ---------- Sending ----------
  async function deliver(msg: ChatMessage) {
    const { error: err } = await supabase.from("group_messages").insert({
      id: msg.id,
      group_id: groupId,
      user_id: userId,
      content: msg.content,
      reply_to: msg.reply_to,
    });
    // 23505 = already saved by an earlier attempt, so it counts as sent
    const failed = !!err && err.code !== "23505";
    setMessages(cur => cur.map(m => (m.id === msg.id ? { ...m, status: failed ? "failed" : undefined } : m)));
  }

  function queueMessage(content: string) {
    const text = content.trim();
    if (!text || !userId) return;
    const msg: ChatMessage = {
      id: uid(),
      group_id: groupId,
      user_id: userId,
      content: text,
      created_at: new Date().toISOString(),
      reply_to: replyTo?.id ?? null,
      edited_at: null,
      status: "sending",
    };
    stickRef.current = true;
    setMessages(cur => sortMessages([...cur, msg]));
    setReplyTo(null);
    deliver(msg);
  }

  function retry(msg: ChatMessage) {
    setMessages(cur => cur.map(m => (m.id === msg.id ? { ...m, status: "sending" } : m)));
    deliver(msg);
  }

  function discard(id: string) {
    setMessages(cur => cur.filter(m => m.id !== id));
  }

  async function saveEdit(text: string) {
    const target = messages.find(m => m.id === editingId);
    cancelEdit();
    if (!target || text === target.content) return;

    setMessages(cur => cur.map(m => (m.id === target.id ? { ...m, content: text, edited_at: new Date().toISOString() } : m)));
    const { data, error: err } = await supabase
      .from("group_messages")
      .update({ content: text })
      .eq("id", target.id)
      .eq("user_id", userId)
      .select("id");

    if (err || !data?.length) {
      setError(err?.message ?? "Could not edit message.");
      setMessages(cur => cur.map(m => (m.id === target.id ? target : m)));
    }
  }

  async function submit() {
    const text = draft.trim();
    if (!text) return;
    if (editingId) {
      await saveEdit(text);
      return;
    }
    queueMessage(text);
    setDraft("");
    setMentionQuery(null);
  }

  function sendSticker(id: string) {
    queueMessage(`${STICKER_PREFIX}${id}]]`);
    setShowStickers(false);
  }

  async function remove(msg: ChatMessage) {
    setSelectedId(null);
    if (!confirm("Delete this message?")) return;

    setMessages(cur => cur.filter(m => m.id !== msg.id));
    const { data, error: err } = await supabase.from("group_messages").delete().eq("id", msg.id).select("id");
    if (err || !data?.length) {
      setError(err?.message ?? "Could not delete message.");
      setMessages(cur => sortMessages([...cur, msg]));
    }
  }

  async function toggleReaction(messageId: string, emoji: string) {
    const entry: Reaction = { message_id: messageId, user_id: userId, emoji };
    const mine = reactions.some(r => sameReaction(r, entry));

    setReactions(cur => (mine ? cur.filter(r => !sameReaction(r, entry)) : [...cur, entry]));
    const { error: err } = mine
      ? await supabase.from("group_message_reactions").delete().match(entry)
      : await supabase.from("group_message_reactions").insert({ ...entry, group_id: groupId });

    if (err && err.code !== "23505") {
      setError(err.message);
      setReactions(cur => (mine ? [...cur, entry] : cur.filter(r => !sameReaction(r, entry))));
    }
  }

  async function pin(id: string | null) {
    setSelectedId(null);
    const { error: err } = await supabase.rpc("pin_group_message", { p_group_id: groupId, p_message_id: id });
    if (err) setError(err.message);
    else onRefreshGroup();
  }

  // ---------- Composer ----------
  function startReply(msg: ChatMessage) {
    if (editingId) cancelEdit();
    setReplyTo(msg);
    setSelectedId(null);
    inputRef.current?.focus();
  }

  function startEdit(msg: ChatMessage) {
    setReplyTo(null);
    setEditingId(msg.id);
    setDraft(msg.content);
    setSelectedId(null);
    inputRef.current?.focus();
  }

  function cancelEdit() {
    setEditingId(null);
    setDraft("");
  }

  function copyText(text: string) {
    navigator.clipboard?.writeText(text).catch(() => {});
    setSelectedId(null);
  }

  function notifyTyping() {
    const now = Date.now();
    if (!subscribedRef.current || now - lastTypingSent.current < 2500) return;
    lastTypingSent.current = now;
    channelRef.current?.send({ type: "broadcast", event: "typing", payload: { user_id: userId } });
  }

  function onDraftChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const value = e.target.value;
    setDraft(value);
    if (value.trim() && !editingId) notifyTyping();

    const caret = e.target.selectionStart ?? value.length;
    const match = value.slice(0, caret).match(/(?:^|\s)@(\w*)$/);
    setMentionQuery(match ? match[1].toLowerCase() : null);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Escape") {
      if (editingId) cancelEdit();
      else setReplyTo(null);
      setMentionQuery(null);
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !isTouch()) {
      e.preventDefault();
      void submit();
    }
  }

  const mentionMatches = mentionQuery === null
    ? []
    : members.filter(m => m.user_id !== userId && m.username.toLowerCase().startsWith(mentionQuery)).slice(0, 5);

  function pickMention(username: string) {
    const el = inputRef.current;
    const caret = el?.selectionStart ?? draft.length;
    const before = draft.slice(0, caret).replace(/@\w*$/, `@${username} `);
    setDraft(before + draft.slice(caret));
    setMentionQuery(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(before.length, before.length);
    });
  }

  // ---------- Render helpers ----------
  const byId = useMemo(() => new Map(messages.map(m => [m.id, m])), [messages]);
  const reactionMap = useMemo(() => groupReactions(reactions), [reactions]);
  const today = localDay(new Date());

  const pinnedSnippet = pinnedId ? byId.get(pinnedId) ?? lookup[pinnedId] ?? null : null;

  function renderText(text: string) {
    return tokenize(text).map((token, i) => {
      if (token.type === "link") {
        return (
          <a key={i} className="gp-link" href={token.value} target="_blank" rel="noopener noreferrer nofollow" onClick={e => e.stopPropagation()}>
            {token.value}
          </a>
        );
      }
      if (token.type === "mention") {
        const name = token.value.slice(1).toLowerCase();
        if (!memberLower.has(name)) return token.value;
        return <span key={i} className={`gp-mention ${name === myName.toLowerCase() ? "is-me" : ""}`}>{token.value}</span>;
      }
      return token.value;
    });
  }

  const typingLabel =
    typingNames.length === 1 ? `@${typingNames[0]} is typing…` :
    typingNames.length === 2 ? `@${typingNames[0]} and @${typingNames[1]} are typing…` :
    typingNames.length > 2 ? "Several people are typing…" : "";

  return (
    <div className="gp-card gp-chat">
      <div className="gp-bar">
        <p className="gp-sub">{online.length > 0 ? `${online.length} online · ` : ""}Messages are visible to group members</p>
        <button type="button" className="gp-icon" onClick={() => syncLatest()} aria-label="Refresh chat"><RefreshCw size={14} /></button>
      </div>

      {error && <p className="gp-alert" role="alert">{error}</p>}

      {pinnedId && (
        <div className="gp-pinned">
          <button type="button" onClick={() => jumpTo(pinnedId)}>
            <Pin size={13} />
            <span>
              {pinnedSnippet
                ? <><strong>@{nameOf(pinnedSnippet.user_id)}</strong> {previewOf(pinnedSnippet.content)}</>
                : "Pinned message"}
            </span>
          </button>
          {isOwner && (
            <button type="button" className="gp-icon" onClick={() => pin(null)} aria-label="Unpin message"><PinOff size={13} /></button>
          )}
        </div>
      )}

      <div className="gp-msgs-wrap">
        <div className="gp-messages" ref={boxRef} onScroll={onScroll}>
          {hasMore && (
            <button type="button" className="gp-more" onClick={loadOlder} disabled={loadingOlder}>
              {loadingOlder ? "Loading…" : "Load earlier messages"}
            </button>
          )}

          {loading && <div className="gp-blank" role="status" aria-label="Loading chat"><Loader2 size={20} className="gp-spin" /></div>}

          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const day = localDay(new Date(m.created_at));
            const newDay = !prev || localDay(new Date(prev.created_at)) !== day;
            const grouped = !!prev && !newDay && sameGroup(prev, m);

            const mine = m.user_id === userId;
            const sticker = getSticker(m.content);
            const reply = m.reply_to ? byId.get(m.reply_to) ?? lookup[m.reply_to] ?? null : null;
            const chips = reactionMap[m.id] ?? [];
            const selected = selectedId === m.id;
            const isPinned = pinnedId === m.id;
            const canEdit = mine && !m.status && !sticker;
            const canDelete = !m.status && (mine || isOwner);

            return (
              <Fragment key={m.id}>
                {newDay && <div className="gp-day"><span>{dayLabel(day, today)}</span></div>}

                <div id={`gpmsg-${m.id}`} className={`gp-msg ${mine ? "is-mine" : ""} ${grouped ? "is-grouped" : ""}`}>
                  {!mine && (grouped
                    ? <span className="gp-avatar-gap" />
                    : (
                      <span className="gp-av-wrap">
                        <Avatar name={nameOf(m.user_id)} />
                        {studying.has(m.user_id) && <i className="gp-av-live" title="Studying now" />}
                      </span>
                    ))}

                  <div className="gp-msg-body">
                    <div
                      className={`gp-bubble ${sticker ? "is-sticker" : ""} ${m.status === "sending" ? "is-sending" : ""} ${m.status === "failed" ? "is-failed" : ""}`}
                      tabIndex={m.status ? -1 : 0}
                      onClick={() => !m.status && setSelectedId(selected ? null : m.id)}
                      onKeyDown={e => {
                        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ") && !m.status) {
                          e.preventDefault();
                          setSelectedId(selected ? null : m.id);
                        }
                      }}
                    >
                      {!mine && !grouped && <p className="gp-from">@{nameOf(m.user_id)}</p>}

                      {m.reply_to && (
                        <button type="button" className="gp-quote" onClick={e => { e.stopPropagation(); jumpTo(m.reply_to!); }}>
                          <strong>@{reply ? nameOf(reply.user_id) : "…"}</strong>
                          <span>{reply ? previewOf(reply.content) : "Original message"}</span>
                        </button>
                      )}

                      {sticker
                        ? <span role="img" aria-label={sticker.label} className="gp-sticker">{sticker.emoji}</span>
                        : <p className="gp-text">{renderText(m.content)}</p>}

                      <p className="gp-stamp">
                        {isPinned ? "📌 " : ""}{m.edited_at ? "edited · " : ""}{timeLabel(m.created_at)}{m.status === "sending" ? " · sending…" : ""}
                      </p>
                    </div>

                    {m.status === "failed" && (
                      <div className="gp-failed">
                        <span>Not sent</span>
                        <button type="button" onClick={() => retry(m)}>Retry</button>
                        <button type="button" onClick={() => discard(m.id)}>Discard</button>
                      </div>
                    )}

                    {chips.length > 0 && (
                      <div className="gp-reacts">
                        {chips.map(chip => (
                          <button
                            key={chip.emoji}
                            type="button"
                            disabled={!!m.status}
                            className={chip.users.includes(userId) ? "is-mine" : ""}
                            title={chip.users.map(id => `@${nameOf(id)}`).join(", ")}
                            onClick={() => toggleReaction(m.id, chip.emoji)}
                          >
                            <span>{chip.emoji}</span>{chip.users.length}
                          </button>
                        ))}
                      </div>
                    )}

                    {selected && (
                      <div className="gp-tray">
                        <div className="gp-quick">
                          {QUICK_REACTIONS.map(emoji => (
                            <button key={emoji} type="button" onClick={() => { toggleReaction(m.id, emoji); setSelectedId(null); }} aria-label={`React ${emoji}`}>{emoji}</button>
                          ))}
                        </div>
                        <div className="gp-tray-actions">
                          <button type="button" onClick={() => startReply(m)}><CornerUpLeft size={13} /> Reply</button>
                          {!sticker && <button type="button" onClick={() => copyText(m.content)}><Copy size={13} /> Copy</button>}
                          {canEdit && <button type="button" onClick={() => startEdit(m)}><Pencil size={13} /> Edit</button>}
                          {isOwner && (isPinned
                            ? <button type="button" onClick={() => pin(null)}><PinOff size={13} /> Unpin</button>
                            : <button type="button" onClick={() => pin(m.id)}><Pin size={13} /> Pin</button>)}
                          {canDelete && <button type="button" className="is-danger" onClick={() => remove(m)}><Trash2 size={13} /> Delete</button>}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </Fragment>
            );
          })}

          {!loading && !messages.length && <p className="gp-blank">No messages yet. Say hello 👋</p>}
        </div>

        {away && (
          <button type="button" className="gp-jump" onClick={jumpToLatest}>
            <ArrowDown size={14} /> {newBelow > 0 ? <>New messages <b>{newBelow}</b></> : "Latest"}
          </button>
        )}
      </div>

      {typingLabel && <p className="gp-typing" aria-live="polite">{typingLabel}</p>}

      {showStickers && (
        <div className="gp-stickers">
          {STICKERS.map(sticker => (
            <button key={sticker.id} type="button" onClick={() => sendSticker(sticker.id)} title={sticker.label}>
              <span>{sticker.emoji}</span>
              <small>{sticker.label}</small>
            </button>
          ))}
        </div>
      )}

      {editingId && (
        <div className="gp-ctx">
          <Pencil size={13} />
          <span>Editing message</span>
          <button type="button" onClick={cancelEdit} aria-label="Cancel edit"><X size={14} /></button>
        </div>
      )}

      {replyTo && (
        <div className="gp-ctx">
          <CornerUpLeft size={13} />
          <span><strong>@{nameOf(replyTo.user_id)}</strong> {previewOf(replyTo.content)}</span>
          <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply"><X size={14} /></button>
        </div>
      )}

      {mentionMatches.length > 0 && (
        <div className="gp-mentions">
          {mentionMatches.map(m => (
            <button key={m.user_id} type="button" onMouseDown={e => e.preventDefault()} onClick={() => pickMention(m.username)}>
              <Avatar name={m.username} /> @{m.username}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={e => { e.preventDefault(); void submit(); }} className="gp-compose">
        <button type="button" className="gp-icon gp-big" onClick={() => setShowStickers(v => !v)} aria-label={showStickers ? "Close stickers" : "Open stickers"} aria-expanded={showStickers}>
          {showStickers ? <X size={18} /> : <Smile size={18} />}
        </button>
        <textarea
          ref={inputRef}
          className="gp-input gp-grow"
          rows={1}
          value={draft}
          maxLength={MAX_LEN}
          onChange={onDraftChange}
          onKeyDown={onKeyDown}
          placeholder={editingId ? "Edit your message…" : "Write a message… (@ to mention)"}
          aria-label="Message"
        />
        <button type="submit" className="gp-primary gp-big" disabled={!draft.trim()} aria-label={editingId ? "Save edit" : "Send message"}>
          <Send size={16} />
        </button>
      </form>
      {draft.length > 800 && <p className={`gp-count ${draft.length > 950 ? "is-near" : ""}`}>{draft.length}/{MAX_LEN}</p>}
    </div>
  );
}

export default memo(GroupChat);