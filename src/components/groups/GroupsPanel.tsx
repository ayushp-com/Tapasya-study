"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Search, Plus, Users, Lock, Globe, Link2, X, Loader2, RefreshCw, Crown, Target,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import GroupRoom from "./GroupRoom";
import { CATEGORIES, tint, type Group, type Member } from "./shared";
import "./groups.css";

const supabase = createClient();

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
  group, members, isMember, busy, onOpen, onJoin,
}: {
  group: Group;
  members: Member[];
  isMember: boolean;
  busy: boolean;
  onOpen: () => void;
  onJoin: () => void;
}) {
  const count = members.length;
  const full = group.max_members !== null && count >= group.max_members;
  const leader = members.find(m => m.role === "owner" || m.user_id === group.created_by);

  return (
    <div className="gp-card gp-group" style={tint(group.category)}>
      <button type="button" className="gp-group-open" onClick={onOpen}>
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
        <span className="gp-desc">{group.description || "No description yet."}</span>
        <span className="gp-meta">
          <span><Target size={13} /> {group.goal_hours ?? 2}h/day</span>
          <span><Users size={13} /> {count}/{group.max_members ?? "∞"}</span>
          <span className="gp-leader"><Crown size={13} /> @{leader?.username ?? "student"}</span>
        </span>
        {group.max_members !== null && (
          <span className="gp-meter"><span style={{ width: `${Math.min(100, (count / group.max_members) * 100)}%` }} /></span>
        )}
      </button>

      {isMember
        ? <button type="button" className="gp-ghost" onClick={onOpen}>Open room</button>
        : <button type="button" className="gp-primary" onClick={onJoin} disabled={busy || full}>{full ? "Group full" : "Join group"}</button>}
    </div>
  );
}

export default function GroupsPanel() {
  const [tab, setTab] = useState<"discover" | "mine">("discover");
  const [groups, setGroups] = useState<Group[]>([]);
  const [myGroupIds, setMyGroupIds] = useState<string[]>([]);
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
  const [inviteInput, setInviteInput] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const loadGroups = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;

      const user = authData.user;
      if (!user) {
        setLoadError("Please sign in to use Groups.");
        return;
      }
      setUserId(user.id);

      // Fetch groups visible to this user.
      const { data: groupData, error: groupError } = await supabase
        .from("study_groups")
        .select("*")
        .order("created_at", { ascending: false });
      if (groupError) throw groupError;

      // Fetch the current user's memberships.
      const { data: membershipData, error: membershipError } = await supabase
        .from("group_members")
        .select("group_id, role")
        .eq("user_id", user.id);
      if (membershipError) throw membershipError;

      // Fetch usernames for visible group members.
      const visibleIds = (groupData ?? []).map((group: Group) => group.id);
      const grouped: Record<string, Member[]> = {};

      if (visibleIds.length) {
        const { data: memberData, error: memberError } = await supabase
          .from("group_members")
          .select("group_id, user_id, role")
          .in("group_id", visibleIds);
        if (memberError) throw memberError;

        const rows = memberData ?? [];
        const userIds = [...new Set(rows.map((m: { user_id: string }) => m.user_id))];
        const names: Record<string, string> = {};

        if (userIds.length) {
          const { data: profileRows, error: profilesError } = await supabase
            .from("profiles")
            .select("id, username")
            .in("id", userIds);
          if (profilesError) throw profilesError;

          for (const p of profileRows ?? []) names[p.id] = p.username ?? "student";
        }

        for (const member of rows) {
          (grouped[member.group_id] ??= []).push({
            user_id: member.user_id,
            role: member.role,
            username: names[member.user_id] ?? "student",
          });
        }
      }

      setMyGroupIds((membershipData ?? []).map((item: { group_id: string }) => item.group_id));
      setGroups((groupData ?? []) as Group[]);
      setMembers(grouped);
      setLoadError("");
    } catch (err: any) {
      console.error("Groups load error:", err);
      setLoadError(err.message ?? "Could not load groups.");
    } finally {
      if (showLoader) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGroups();

    // Live updates when another user creates/deletes a group or joins/leaves.
    const channel = supabase
      .channel("tapasya-groups-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "study_groups" }, () => loadGroups(false))
      .on("postgres_changes", { event: "*", schema: "public", table: "group_members" }, () => loadGroups(false))
      .subscribe();

    // Fallback refresh for projects where Supabase Realtime is not enabled.
    const timer = window.setInterval(() => loadGroups(false), 20000);
    const handleFocus = () => loadGroups(false);
    window.addEventListener("focus", handleFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", handleFocus);
      supabase.removeChannel(channel);
    };
  }, [loadGroups]);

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
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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

  function joinGroup(group: Group) {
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

    run(async () => {
      const { data, error: rpcError } = await supabase.rpc("join_study_group_by_code", {
        p_invite_code: inviteInput.trim().toUpperCase(),
      });
      if (rpcError) throw rpcError;

      setShowJoinCode(false);
      setInviteInput("");
      setTab("mine");
      await loadGroups(false);
      setNotice("You joined the group.");
      if (typeof data === "string") setSelectedId(data);
    }, "Invalid invite code.");
  }

  function leaveGroup(group: Group) {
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

  function deleteGroup(group: Group) {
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

  // Derived from the latest list, so the open room never shows stale details
  const selected = groups.find(g => g.id === selectedId) ?? null;
  const myCount = groups.filter(g => myGroupIds.includes(g.id)).length;
  const query = search.trim().toLowerCase();

  const filtered = groups.filter(group => {
    if (tab === "mine" && !myGroupIds.includes(group.id)) return false;
    if (tab === "discover" && !group.is_public) return false;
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
          userId={userId}
          isMember={myGroupIds.includes(selected.id)}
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
              <button type="button" className="gp-ghost" onClick={() => { setError(""); setShowJoinCode(true); }}><Link2 size={14} /> Join with code</button>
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
                  members={members[group.id] ?? []}
                  isMember={myGroupIds.includes(group.id)}
                  busy={busy}
                  onOpen={() => setSelectedId(group.id)}
                  onJoin={() => joinGroup(group)}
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
              {([[true, "Public", "Anyone can discover", Globe], [false, "Private", "Invite code required", Lock]] as const).map(([value, title, help, Icon]) => (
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
        <div className="gp-overlay" onMouseDown={e => e.target === e.currentTarget && setShowJoinCode(false)}>
          <form onSubmit={joinByCode} className="gp-modal" role="dialog" aria-modal="true" aria-label="Join with code">
            <div className="gp-bar">
              <div>
                <h2 className="gp-heading">Join with code</h2>
                <p className="gp-sub">Enter the invite code shared by the group owner.</p>
              </div>
              <button type="button" className="gp-icon" onClick={() => setShowJoinCode(false)} aria-label="Close"><X size={16} /></button>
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
