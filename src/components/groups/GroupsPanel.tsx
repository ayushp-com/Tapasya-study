"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Search, Plus, Users, Lock, Globe, Link2, X, Loader2, RefreshCw, Crown, Target,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { usePolling } from "@/lib/usePolling";
import GroupRoom from "./GroupRoom";
import { CATEGORIES, tint, type Group, type Member } from "./shared";
import "./groups.css";

const supabase = createClient();

// What the list_groups() database function returns for every group.
// Private groups only show safe details to people who have not joined.
type GroupRow = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  goal_hours: number | string | null;
  max_members: number | null;
  is_public: boolean;
  created_by: string;
  created_at: string;
  pinned_message_id: string | null;
  invite_code: string | null;
  member_count: number;
  is_member: boolean;
  leader_username: string | null;
};

type GroupInfo = Group & {
  member_count: number;
  is_member: boolean;
  leader_username: string | null;
};

const EMPTY_FORM = {
  name: "",
  description: "",
  category: "General",
  goalHours: "2",
  isPublic: true,
  unlimited: false,
  maxMember: "30",
};

const timeAgo = (value: string) => {
  const minutes = Math.floor(Math.max(0, Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
};

// Defined outside the panel so cards are not re-created on every render
function GroupCard({
  group, busy, onOpen, onJoin, onEnterCode,
}: {
  group: GroupInfo;
  busy: boolean;
  onOpen: () => void;
  onJoin: () => void;
  onEnterCode: () => void;
}) {
  const count = group.member_count;
  const full = group.max_members !== null && count >= group.max_members;
  // A private group you have not joined: the room opens only after the invite code
  const locked = !group.is_public && !group.is_member;
  const openCard = locked ? (full ? undefined : onEnterCode) : onOpen;

  return (
    <div className="gp-card gp-group" style={tint(group.category)}>
      <button type="button" className="gp-group-open" onClick={openCard}>
        <span className="gp-group-head">
          <span className="gp-badge">{group.name.charAt(0).toUpperCase()}</span>
          <span className="gp-grow">
            <span className="gp-group-name">{group.name}</span>
            <span className="gp-chips">
              <span className="gp-chip">{group.category ?? "General"}</span>
              {group.is_public ? <Globe size={12} /> : <Lock size={12} />}
              <span>{group.is_public ? "Public" : "Private"} · {timeAgo(group.created_at)}</span>
            </span>
          </span>
        </span>
        <span className="gp-desc">
          {locked ? "Private group. Enter the invite code to join." : group.description || "No description yet."}
        </span>
        <span className="gp-meta">
          <span><Target size={13} /> {group.goal_hours ?? 2}h/day</span>
          <span style={full ? { color: "var(--red)" } : undefined}>
            <Users size={13} /> {count}/{group.max_members ?? "∞"}{full ? " · Full" : ""}
          </span>
          <span className="gp-leader"><Crown size={13} /> @{group.leader_username ?? "student"}</span>
        </span>
        {group.max_members !== null && (
          <span className="gp-meter"><span style={{ width: `${Math.min(100, (count / group.max_members) * 100)}%` }} /></span>
        )}
      </button>

      {group.is_member ? (
        <button type="button" className="gp-ghost" onClick={onOpen}>Open room</button>
      ) : full ? (
        <button type="button" className="gp-primary" disabled>Group full</button>
      ) : locked ? (
        <button type="button" className="gp-ghost" onClick={onEnterCode} disabled={busy}><Lock size={14} /> Enter code</button>
      ) : (
        <button type="button" className="gp-primary" onClick={onJoin} disabled={busy}>Join group</button>
      )}
    </div>
  );
}

export default function GroupsPanel() {
  const [tab, setTab] = useState<"discover" | "mine">("discover");
  const [groups, setGroups] = useState<GroupInfo[]>([]);
  const [members, setMembers] = useState<Record<string, Member[]>>({});
  const [userId, setUserId] = useState("");

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [showJoinCode, setShowJoinCode] = useState(false);
  // When set, the code box is for this one private group (opened from its card)
  const [codeTarget, setCodeTarget] = useState<GroupInfo | null>(null);
  const [inviteInput, setInviteInput] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const userIdRef = useRef("");
  const loadSeq = useRef(0);

  const loadGroups = useCallback(async (showLoader = true) => {
    // Only the newest load is allowed to update the screen
    const seq = ++loadSeq.current;
    if (showLoader) setLoading(true);

    try {
      // The user id never changes, so ask the auth server only once
      let uid = userIdRef.current;
      if (!uid) {
        const { data: authData, error: authError } = await supabase.auth.getSession();
        if (authError) throw authError;
        if (!authData.session?.user) {
          setLoadError("Please sign in to use Groups.");
          return;
        }
        uid = authData.session.user.id;
        userIdRef.current = uid;
        setUserId(uid);
      }

      // One call returns every group with a correct member count, and the member names of the
      // groups you are in. Private groups hide their description, and the invite code and member
      // names only reach members.
      let list: GroupInfo[];
      const grouped: Record<string, Member[]> = {};

      const { data: combined, error: combinedError } = await supabase.rpc("list_groups_with_members");

      if (!combinedError) {
        const rows = (combined ?? []) as (GroupRow & { members?: Member[] })[];
        list = rows.map(({ members: _members, ...row }) => ({
          ...row,
          goal_hours: row.goal_hours == null ? null : Number(row.goal_hours),
          member_count: Number(row.member_count) || 0,
        }));
        for (const row of rows) {
          if (row.is_member && row.members?.length) grouped[row.id] = row.members;
        }
      } else if (
        combinedError.code === "PGRST202" ||
        combinedError.code === "42883" ||
        /could not find the function/i.test(combinedError.message ?? "")
      ) {
        // The combined function is not in the database yet: use the older three-request way
        const { data: rows, error: groupError } = await supabase.rpc("list_groups");
        if (groupError) throw groupError;

        list = ((rows ?? []) as GroupRow[]).map(row => ({
          ...row,
          goal_hours: row.goal_hours == null ? null : Number(row.goal_hours),
          member_count: Number(row.member_count) || 0,
        }));

        const mine = list.filter(group => group.is_member).map(group => group.id);
        if (mine.length) {
          const { data: memberData, error: memberError } = await supabase
            .from("group_members")
            .select("group_id, user_id, role")
            .in("group_id", mine);
          if (memberError) throw memberError;

          const memberRows = memberData ?? [];
          const userIds = [...new Set(memberRows.map((m: { user_id: string }) => m.user_id))];
          const names: Record<string, string> = {};

          if (userIds.length) {
            const { data: profileRows, error: profilesError } = await supabase
              .from("profiles")
              .select("id, username")
              .in("id", userIds);
            if (profilesError) throw profilesError;

            for (const p of profileRows ?? []) names[p.id] = p.username ?? "student";
          }

          for (const member of memberRows) {
            (grouped[member.group_id] ??= []).push({
              user_id: member.user_id,
              role: member.role,
              username: names[member.user_id] ?? "student",
            });
          }
        }
      } else {
        throw combinedError;
      }

      if (seq !== loadSeq.current) return; // a newer load already started
      setGroups(list);
      setMembers(grouped);
      setLoadError("");
    } catch (err: any) {
      console.error("Groups load error:", err);
      if (seq === loadSeq.current) setLoadError(err.message ?? "Could not load groups.");
    } finally {
      if (showLoader) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  // Refresh every minute while this tab is visible and the person is active. Coming back
  // to the tab refreshes right away (not more than once every 10 seconds).
  usePolling(() => loadGroups(false), 60_000, { immediate: false });

  // Success messages disappear on their own
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setShowCreate(false);
      setShowJoinCode(false);
      setCodeTarget(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function openCodeBox(target: GroupInfo | null) {
    setError("");
    setInviteInput("");
    setCodeTarget(target);
    setShowJoinCode(true);
  }

  function closeCodeBox() {
    setShowJoinCode(false);
    setCodeTarget(null);
  }

  // Runs a write action with shared busy / error handling
  async function run(action: () => Promise<void>, fallback: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await action();
    } catch (err: any) {
      setError(err.message ?? fallback);
    } finally {
      setBusy(false);
    }
  }

  function createGroup(e: React.FormEvent) {
    e.preventDefault();

    run(async () => {
      const { data, error: rpcError } = await supabase.rpc("create_study_group", {
        p_name: form.name.trim(),
        p_description: form.description.trim(),
        p_category: form.category,
        p_goal_hours: Number(form.goalHours) || 2,
        p_max_member: form.unlimited ? null : Number(form.maxMember),
        p_is_public: form.isPublic,
      });
      if (rpcError) throw rpcError;

      const created = Array.isArray(data) ? data[0] : data;
      const createdId = typeof created === "string" ? created : created?.group_id ?? created?.id;

      setShowCreate(false);
      setForm(EMPTY_FORM);
      setTab("mine");
      setNotice("Your group has been created.");
      await loadGroups(false);
      // The room opens as soon as the new group is in the list
      if (createdId) setSelectedId(createdId);
    }, "Could not create group.");
  }

  function joinGroup(group: GroupInfo) {
    run(async () => {
      const { error: rpcError } = await supabase.rpc("join_study_group", {
        p_group_id: group.id,
        p_invite_code: null,
      });
      if (rpcError) throw rpcError;

      await loadGroups(false);
      setNotice(`You joined ${group.name}.`);
    }, "Could not join this group.");
  }

  function joinByCode(e: React.FormEvent) {
    e.preventDefault();
    const target = codeTarget;
    const code = inviteInput.trim().toUpperCase();

    run(async () => {
      let joinedId: string | null = null;

      if (target) {
        // Opened from a private group's card: the code must match that group
        const { error: rpcError } = await supabase.rpc("join_study_group", {
          p_group_id: target.id,
          p_invite_code: code,
        });
        if (rpcError) throw rpcError;
        joinedId = target.id;
      } else {
        const { data, error: rpcError } = await supabase.rpc("join_study_group_by_code", {
          p_invite_code: code,
        });
        if (rpcError) throw rpcError;
        if (typeof data === "string") joinedId = data;
      }

      closeCodeBox();
      setInviteInput("");
      setTab("mine");
      await loadGroups(false);
      setNotice(target ? `You joined ${target.name}.` : "You joined the group.");
      if (joinedId) setSelectedId(joinedId);
    }, "Invalid invite code.");
  }

  function leaveGroup(group: GroupInfo) {
    if (!confirm(`Leave "${group.name}"?`)) return;

    run(async () => {
      const { error: deleteError } = await supabase
        .from("group_members")
        .delete()
        .eq("group_id", group.id)
        .eq("user_id", userId)
        .eq("role", "member");
      if (deleteError) throw deleteError;

      setSelectedId(null);
      await loadGroups(false);
      setNotice("You left the group.");
    }, "Could not leave the group. Group owners cannot leave their own group.");
  }

  function deleteGroup(group: GroupInfo) {
    if (!confirm(`Permanently delete "${group.name}"?`)) return;

    run(async () => {
      const { error: deleteError } = await supabase
        .from("study_groups")
        .delete()
        .eq("id", group.id)
        .eq("created_by", userId);
      if (deleteError) throw deleteError;

      setSelectedId(null);
      await loadGroups(false);
      setNotice("Group deleted.");
    }, "Could not delete group.");
  }

  async function copyInvite(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setNotice("Invite code copied.");
    } catch {
      setError(`Could not copy. Your code is ${code}`);
    }
  }

  // Derived from the latest list, so the open room never shows stale details.
  // A private group you have not joined never opens as a room.
  const found = groups.find(g => g.id === selectedId) ?? null;
  const selected = found && (found.is_public || found.is_member) ? found : null;
  const myCount = groups.filter(g => g.is_member).length;
  const query = search.trim().toLowerCase();

  const filtered = groups.filter(group => {
    if (tab === "mine" && !group.is_member) return false;
    if (category !== "All" && group.category !== category) return false;
    return `${group.name} ${group.description ?? ""}`.toLowerCase().includes(query);
  });

  return (
    <div className="gp">
      {selected ? (
        <GroupRoom
          key={selected.id}
          group={selected}
          members={members[selected.id] ?? []}
          memberCount={selected.member_count}
          userId={userId}
          isMember={selected.is_member}
          busy={busy}
          onBack={() => setSelectedId(null)}
          onJoin={() => joinGroup(selected)}
          onLeave={() => leaveGroup(selected)}
          onDelete={() => deleteGroup(selected)}
          onCopy={copyInvite}
          onRefresh={() => loadGroups(false)}
        />
      ) : (
        <div className="gp-stack">
          <div className="gp-card gp-hero gp-intro">
            <div className="gp-grow">
              <h1 className="gp-title">Study groups</h1>
              <p className="gp-sub">Study together. Stay accountable.</p>
            </div>
            <div className="gp-actions">
              <button type="button" className="gp-ghost" onClick={() => openCodeBox(null)}><Link2 size={14} /> Join with code</button>
              <button type="button" className="gp-primary" onClick={() => { setError(""); setShowCreate(true); }}><Plus size={15} /> Create group</button>
            </div>
          </div>

          <div className="gp-segment">
            <button type="button" className={tab === "discover" ? "is-active" : ""} aria-pressed={tab === "discover"} onClick={() => setTab("discover")}>Discover</button>
            <button type="button" className={tab === "mine" ? "is-active" : ""} aria-pressed={tab === "mine"} onClick={() => setTab("mine")}>My groups ({myCount})</button>
          </div>

          <div className="gp-search">
            <label className="gp-search-box">
              <Search size={15} />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search groups..." aria-label="Search groups" />
            </label>
            <button type="button" className="gp-icon gp-big" onClick={() => loadGroups()} aria-label="Refresh groups"><RefreshCw size={15} /></button>
          </div>

          <div className="gp-filters">
            {CATEGORIES.map(item => (
              <button key={item} type="button" className={category === item ? "is-active" : ""} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>
            ))}
          </div>

          {loadError && <p className="gp-alert">{loadError}</p>}

          {loading ? (
            <div className="gp-blank" role="status" aria-label="Loading groups"><Loader2 size={22} className="gp-spin" /></div>
          ) : filtered.length ? (
            <div className="gp-grid">
              {filtered.map(group => (
                <GroupCard
                  key={group.id}
                  group={group}
                  busy={busy}
                  onOpen={() => setSelectedId(group.id)}
                  onJoin={() => joinGroup(group)}
                  onEnterCode={() => openCodeBox(group)}
                />
              ))}
            </div>
          ) : (
            <div className="gp-card gp-blank">
              <Users size={28} />
              <h3 className="gp-heading">{tab === "mine" && !query && category === "All" ? "No groups yet" : "No groups found"}</h3>
              <p>{tab === "mine" ? "Create a group or discover one to start studying together." : "Try another search or create a new group."}</p>
            </div>
          )}
        </div>
      )}

      {showCreate && (
        <div className="gp-overlay" onMouseDown={e => e.target === e.currentTarget && setShowCreate(false)}>
          <form onSubmit={createGroup} className="gp-modal" role="dialog" aria-modal="true" aria-label="Create a group">
            <div className="gp-bar">
              <div>
                <h2 className="gp-heading">Create a group</h2>
                <p className="gp-sub">Build your own study community.</p>
              </div>
              <button type="button" className="gp-icon" onClick={() => setShowCreate(false)} aria-label="Close"><X size={16} /></button>
            </div>

            <label>Group name
              <input className="gp-input" autoFocus required minLength={3} maxLength={40} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Night Owls" />
            </label>

            <label>Description
              <textarea className="gp-input" rows={3} maxLength={180} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="What is this group about?" />
            </label>

            <div className="gp-two">
              <label>Category
                <select className="gp-input" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                  {CATEGORIES.filter(c => c !== "All").map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label>Daily goal (hours)
                <input className="gp-input" type="number" required min="1" max="24" value={form.goalHours} onChange={e => setForm({ ...form, goalHours: e.target.value })} />
              </label>
            </div>

            <div className="gp-two">
              {([[true, "Public", "Anyone can join", Globe], [false, "Private", "Visible to all, invite code to join", Lock]] as const).map(([value, title, help, Icon]) => (
                <button key={title} type="button" className={`gp-choice ${form.isPublic === value ? "is-active" : ""}`} aria-pressed={form.isPublic === value} onClick={() => setForm({ ...form, isPublic: value })}>
                  <Icon size={16} />
                  <strong>{title}</strong>
                  <small>{help}</small>
                </button>
              ))}
            </div>

            <label className="gp-check">
              <input type="checkbox" checked={form.unlimited} onChange={e => setForm({ ...form, unlimited: e.target.checked })} />
              Unlimited members
            </label>

            {!form.unlimited && (
              <label>Maximum members
                <input className="gp-input" required type="number" min="2" max="10000" value={form.maxMember} onChange={e => setForm({ ...form, maxMember: e.target.value })} />
              </label>
            )}

            {error && <p className="gp-alert">{error}</p>}
            <button type="submit" className="gp-primary" disabled={busy || form.name.trim().length < 3}>
              {busy && <Loader2 size={14} className="gp-spin" />} Create group
            </button>
          </form>
        </div>
      )}

      {showJoinCode && (
        <div className="gp-overlay" onMouseDown={e => e.target === e.currentTarget && closeCodeBox()}>
          <form onSubmit={joinByCode} className="gp-modal" role="dialog" aria-modal="true" aria-label={codeTarget ? `Join ${codeTarget.name}` : "Join with code"}>
            <div className="gp-bar">
              <div>
                <h2 className="gp-heading">{codeTarget ? `Join ${codeTarget.name}` : "Join with code"}</h2>
                <p className="gp-sub">
                  {codeTarget ? "This is a private group. Enter its invite code to join." : "Enter the invite code shared by the group owner."}
                </p>
              </div>
              <button type="button" className="gp-icon" onClick={closeCodeBox} aria-label="Close"><X size={16} /></button>
            </div>
            <input className="gp-input gp-code" autoFocus required maxLength={10} value={inviteInput} onChange={e => setInviteInput(e.target.value.toUpperCase())} placeholder="ENTER CODE" aria-label="Invite code" />
            {error && <p className="gp-alert">{error}</p>}
            <button type="submit" className="gp-primary" disabled={busy || !inviteInput.trim()}>{busy ? "Joining..." : "Join group"}</button>
          </form>
        </div>
      )}

      {/* Messages are visible from the list and inside a room */}
      {(notice || (error && !showCreate && !showJoinCode)) && (
        <div className={`gp-toast ${notice ? "" : "is-error"}`} role="status">
          <span>{notice || error}</span>
          <button type="button" onClick={() => { setNotice(""); setError(""); }} aria-label="Dismiss"><X size={14} /></button>
        </div>
      )}
    </div>
  );
}