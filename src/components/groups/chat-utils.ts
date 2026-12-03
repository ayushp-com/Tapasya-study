import { dayStart, shiftDay } from "./shared";

export type ChatMessage = {
  id: string;
  group_id: string;
  user_id: string;
  content: string;
  created_at: string;
  reply_to: string | null;
  edited_at: string | null;
  /** Client-only. Missing = saved on the server. */
  status?: "sending" | "failed";
};

export type Reaction = { message_id: string; user_id: string; emoji: string };
export type Snippet = { user_id: string; content: string };

// ---------- Stickers (stored as a marker in `content`, no migration needed) ----------
export const STICKERS = [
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

export const STICKER_PREFIX = "[[tapasya-sticker:";
export const getSticker = (content: string) => {
  const match = content.match(/^\[\[tapasya-sticker:([a-z0-9_-]+)\]\]$/);
  return match ? STICKERS.find(s => s.id === match[1]) ?? null : null;
};

export const QUICK_REACTIONS = ["👍", "🔥", "❤️", "😂", "🙏", "🎯"];

// ---------- Ids ----------
export function uid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 3) | 8).toString(16);
  });
}

// ---------- Message list helpers ----------
export const sortMessages = (list: ChatMessage[]) =>
  list.slice().sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id));

/**
 * Merge the newest page from the server into what we already show.
 * - server rows replace local copies (this also confirms pending messages)
 * - messages inside the fetched window that the server no longer has were deleted -> dropped
 * - older messages (already paged in) and still-pending messages are kept
 */
export function mergeLatest(current: ChatMessage[], fetched: ChatMessage[], full: boolean) {
  const ids = new Set(fetched.map(m => m.id));
  const oldest = fetched.length ? Date.parse(fetched[0].created_at) : Infinity;
  const kept = current.filter(m => {
    if (ids.has(m.id)) return false;
    if (m.status) return true;
    return full && Date.parse(m.created_at) < oldest;
  });
  return sortMessages([...kept, ...fetched]);
}

export function mergeReactions(current: Reaction[], fetched: Reaction[], windowIds: string[]) {
  const inWindow = new Set(windowIds);
  return [...current.filter(r => !inWindow.has(r.message_id)), ...fetched];
}

export const sameReaction = (a: Reaction, b: Reaction) =>
  a.message_id === b.message_id && a.user_id === b.user_id && a.emoji === b.emoji;

export function groupReactions(list: Reaction[]) {
  const out: Record<string, { emoji: string; users: string[] }[]> = {};
  for (const r of list) {
    const bucket = (out[r.message_id] ??= []);
    const found = bucket.find(b => b.emoji === r.emoji);
    if (found) found.users.push(r.user_id);
    else bucket.push({ emoji: r.emoji, users: [r.user_id] });
  }
  return out;
}

// Same sender, same day, within 5 minutes -> shown as one group
export const sameGroup = (prev: ChatMessage, next: ChatMessage) =>
  prev.user_id === next.user_id &&
  Date.parse(next.created_at) - Date.parse(prev.created_at) < 5 * 60 * 1000;

// ---------- Text ----------
export type Token = { type: "text" | "link" | "mention"; value: string };

export function tokenize(text: string): Token[] {
  const re = /(https?:\/\/[^\s<>]*[^\s<>.,;:!?'")\]])|(@\w+(?:\.\w+)*)/g;
  const out: Token[] = [];
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ type: "text", value: text.slice(last, m.index) });
    out.push(m[1] ? { type: "link", value: m[1] } : { type: "mention", value: m[2] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ type: "text", value: text.slice(last) });
  return out;
}

export function previewOf(content: string) {
  const sticker = getSticker(content);
  if (sticker) return `${sticker.emoji} ${sticker.label}`;
  const flat = content.replace(/\s+/g, " ").trim();
  return flat.length > 90 ? `${flat.slice(0, 90)}…` : flat;
}

// ---------- Dates ----------
export function dayLabel(key: string, today: string) {
  if (key === today) return "Today";
  if (key === shiftDay(today, -1)) return "Yesterday";
  const date = new Date(dayStart(key));
  const sameYear = date.getFullYear() === new Date(dayStart(today)).getFullYear();
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

export const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
