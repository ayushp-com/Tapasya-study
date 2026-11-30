"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Check, X, Plus, Trash2, RotateCcw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Mode = "setup" | "edit";

// Extra fields saved on a subject (like `seconds`) are preserved through the index signature
type Subject = { id: number; name: string; color: string; targetHours: number; [key: string]: unknown };

const exams = [
  "JEE",
  "NEET",
  "UPSC",
  "GATE",
  "CAT",
  "CUET",
  "SSC",
  "Banking",
  "College / University",
  "Other",
];

const COLORS = ["#2196F3", "#22C55E", "#FF7628", "#A78BFA", "#F59E0B", "#14B8A6", "#EC4899", "#EF4444"];

const EXAM_DEFAULT_SUBJECTS: Record<string, { name: string; color: string; targetHours: number }[]> = {
  JEE: [
    { name: "PHYSICS", color: "#2196F3", targetHours: 1 },
    { name: "CHEMISTRY", color: "#22C55E", targetHours: 1 },
    { name: "MATHEMATICS", color: "#FF7628", targetHours: 2 },
  ],
  NEET: [
    { name: "PHYSICS", color: "#2196F3", targetHours: 1 },
    { name: "CHEMISTRY", color: "#22C55E", targetHours: 1 },
    { name: "BIOLOGY", color: "#A78BFA", targetHours: 2 },
  ],
  UPSC: [
    { name: "POLITY", color: "#2196F3", targetHours: 1 },
    { name: "HISTORY", color: "#F59E0B", targetHours: 1 },
    { name: "GEOGRAPHY", color: "#22C55E", targetHours: 1 },
    { name: "ECONOMY", color: "#A78BFA", targetHours: 1 },
    { name: "ENVIRONMENT", color: "#14B8A6", targetHours: 1 },
    { name: "CURRENT AFFAIRS", color: "#EC4899", targetHours: 1 },
  ],
  GATE: [
    { name: "ENGINEERING MATHEMATICS", color: "#2196F3", targetHours: 1 },
    { name: "GENERAL APTITUDE", color: "#22C55E", targetHours: 1 },
    { name: "CORE SUBJECT", color: "#FF7628", targetHours: 2 },
  ],
  CAT: [
    { name: "QUANTITATIVE APTITUDE", color: "#2196F3", targetHours: 1 },
    { name: "VARC", color: "#22C55E", targetHours: 1 },
    { name: "DILR", color: "#FF7628", targetHours: 1 },
  ],
  CUET: [
    { name: "LANGUAGE", color: "#2196F3", targetHours: 1 },
    { name: "DOMAIN SUBJECTS", color: "#22C55E", targetHours: 2 },
    { name: "GENERAL TEST", color: "#FF7628", targetHours: 1 },
  ],
  SSC: [
    { name: "QUANTITATIVE APTITUDE", color: "#2196F3", targetHours: 1 },
    { name: "REASONING", color: "#22C55E", targetHours: 1 },
    { name: "ENGLISH", color: "#FF7628", targetHours: 1 },
    { name: "GENERAL AWARENESS", color: "#A78BFA", targetHours: 1 },
  ],
  Banking: [
    { name: "QUANTITATIVE APTITUDE", color: "#2196F3", targetHours: 1 },
    { name: "REASONING", color: "#22C55E", targetHours: 1 },
    { name: "ENGLISH", color: "#FF7628", targetHours: 1 },
    { name: "BANKING AWARENESS", color: "#A78BFA", targetHours: 1 },
  ],
  "College / University": [
    { name: "SUBJECT 1", color: "#2196F3", targetHours: 1 },
    { name: "SUBJECT 2", color: "#22C55E", targetHours: 1 },
    { name: "SUBJECT 3", color: "#FF7628", targetHours: 1 },
  ],
  Other: [
    { name: "SUBJECT 1", color: "#2196F3", targetHours: 1 },
    { name: "SUBJECT 2", color: "#22C55E", targetHours: 1 },
    { name: "SUBJECT 3", color: "#FF7628", targetHours: 1 },
  ],
};

function getDefaultSubjects(exam: string): Subject[] {
  return (EXAM_DEFAULT_SUBJECTS[exam] ?? EXAM_DEFAULT_SUBJECTS.Other).map((subject, index) => ({
    id: index + 1,
    ...subject,
    seconds: 0,
  }));
}

const inputClass =
  "h-11 w-full rounded-md border border-[#303030] bg-[#191919] px-3 text-sm outline-none focus:border-[#D97736]";

export default function ProfileForm({ mode }: { mode: Mode }) {
  const editing = mode === "edit";
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [userId, setUserId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [originalUsername, setOriginalUsername] = useState("");
  const [exam, setExam] = useState("");
  const [age, setAge] = useState("");
  const [subjects, setSubjects] = useState<Subject[]>([]);

  const [loading, setLoading] = useState(editing);
  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadUser() {
      const { data, error } = await supabase.auth.getUser();

      if (error || !data.user) {
        router.replace("/auth");
        return;
      }

      const user = data.user;
      setUserId(user.id);

      const name =
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.user_metadata?.display_name ||
        "";

      setDisplayName(name);

      const { data: profile } = await supabase
        .from("profiles")
        .select("username, exam, age, display_name, subjects")
        .eq("id", user.id)
        .maybeSingle();

      // Setup page is only for new users. The edit page stays open for everyone.
      if (!editing && profile?.username && profile?.exam && profile?.age) {
        router.replace("/");
        return;
      }

      if (profile) {
        setUsername(profile.username || "");
        setOriginalUsername(profile.username || "");
        setExam(profile.exam || "");
        setAge(profile.age ? String(profile.age) : "");
        setDisplayName(profile.display_name || name);
        if (Array.isArray(profile.subjects) && profile.subjects.length) {
          setSubjects(profile.subjects as Subject[]);
        } else if (profile.exam) {
          setSubjects(getDefaultSubjects(profile.exam));
        }
      }

      setLoading(false);
    }

    void loadUser();
  }, [router, supabase, editing]);

  useEffect(() => {
    const cleanUsername = username.trim().toLowerCase();

    if (
      cleanUsername.length < 3 ||
      cleanUsername.length > 20 ||
      !/^[a-z0-9_]+$/.test(cleanUsername)
    ) {
      setAvailable(null);
      setChecking(false);
      return;
    }

    // Keeping your current username is always fine
    if (editing && cleanUsername === originalUsername.toLowerCase()) {
      setAvailable(true);
      setChecking(false);
      return;
    }

    let cancelled = false;

    const timeout = setTimeout(async () => {
      setChecking(true);

      const { data, error } = await supabase
        .from("profiles")
        .select("id")
        .ilike("username", cleanUsername)
        .neq("id", userId)
        .maybeSingle();

      if (cancelled) return;

      setChecking(false);
      setAvailable(error ? null : !data);
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [username, userId, supabase, editing, originalUsername]);

  function handleExamChange(value: string) {
    setExam(value);
    // New users get the exam's starter subjects automatically.
    // Existing users keep their subjects and can press "Reset to defaults" instead.
    if (!editing) setSubjects(value ? getDefaultSubjects(value) : []);
  }

  function updateSubject(id: number, patch: Partial<Subject>) {
    setSubjects((current) => current.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  function removeSubject(id: number) {
    setSubjects((current) => current.filter((s) => s.id !== id));
  }

  function addSubject() {
    setSubjects((current) => [
      ...current,
      {
        id: current.reduce((max, s) => Math.max(max, s.id), 0) + 1,
        name: "",
        color: COLORS[current.length % COLORS.length],
        targetHours: 1,
        seconds: 0,
      },
    ]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const cleanUsername = username.trim().toLowerCase();
    const numericAge = Number(age);

    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      setError("Username must be 3–20 characters (letters, numbers or _).");
      return;
    }

    if (available !== true) {
      setError("Please choose an available username.");
      return;
    }

    if (!exam) {
      setError("Please select the exam you're preparing for.");
      return;
    }

    if (!Number.isInteger(numericAge) || numericAge < 13 || numericAge > 100) {
      setError("Please enter a valid age between 13 and 100.");
      return;
    }

    const cleanSubjects = subjects.map((s) => ({
      ...s,
      name: s.name.trim().toUpperCase(),
      targetHours: Math.min(24, Math.max(0, Number(s.targetHours) || 0)),
    }));

    if (!cleanSubjects.length) {
      setError("Add at least one subject.");
      return;
    }

    if (cleanSubjects.some((s) => !s.name)) {
      setError("Every subject needs a name.");
      return;
    }

    if (new Set(cleanSubjects.map((s) => s.name)).size !== cleanSubjects.length) {
      setError("Two subjects have the same name. Please rename one.");
      return;
    }

    setSaving(true);

    const { data: authData } = await supabase.auth.getUser();

    if (!authData.user || authData.user.id !== userId) {
      setSaving(false);
      setError("Your session expired. Please sign in again.");
      return;
    }

    const { error: saveError } = await supabase.from("profiles").upsert(
      {
        id: userId,
        username: cleanUsername,
        display_name: displayName.trim(),
        exam,
        age: numericAge,
        subjects: cleanSubjects,
      },
      { onConflict: "id" }
    );

    setSaving(false);

    if (saveError) {
      if (saveError.code === "23505") {
        setAvailable(false);
        setError("This username is already taken. Try another one.");
      } else {
        setError(saveError.message);
      }
      return;
    }

    router.replace("/");
    router.refresh();
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#111111] text-[#999999]">
        <Loader2 size={20} className="animate-spin" />
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#111111] px-5 py-12 text-[#e5e5e5]">
      <section className="w-full max-w-[420px]">
        <p className="text-[13px] font-medium text-[#999999]">TAPASYA</p>

        <h1 className="mt-3 text-[27px] font-semibold tracking-tight">
          {editing ? "Edit your profile" : "Set up your profile"}
        </h1>

        <p className="mt-2 text-[13px] text-[#888888]">
          {editing
            ? "Update your details, exam and subjects anytime."
            : "A few details before you start studying."}
        </p>

        <form onSubmit={handleSubmit} className="mt-9 space-y-5">
          <div>
            <label className="mb-2 block text-[11px] text-[#999999]">DISPLAY NAME</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              maxLength={50}
              placeholder="Your name"
              className={inputClass}
            />
          </div>

          <div>
            <label className="mb-2 block text-[11px] text-[#999999]">USERNAME</label>

            <div className="relative">
              <input
                value={username}
                onChange={(e) =>
                  setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))
                }
                required
                minLength={3}
                maxLength={20}
                placeholder="e.g. ayush_21"
                className={`${inputClass} pr-10`}
              />

              <span className="absolute right-3 top-1/2 -translate-y-1/2">
                {checking && <Loader2 size={16} className="animate-spin text-[#999999]" />}
                {!checking && available === true && <Check size={17} className="text-green-500" />}
                {!checking && available === false && <X size={17} className="text-red-500" />}
              </span>
            </div>

            <p className="mt-2 text-[10px] text-[#777777]">
              3–20 characters. Letters, numbers and underscores only.
            </p>

            {!checking && available === true && (
              <p className="mt-1 text-[11px] text-green-500">
                {editing && username.trim().toLowerCase() === originalUsername.toLowerCase()
                  ? "This is your current username"
                  : "Username available"}
              </p>
            )}

            {!checking && available === false && (
              <p className="mt-1 text-[11px] text-red-400">Username is already taken or invalid</p>
            )}
          </div>

          <div>
            <label className="mb-2 block text-[11px] text-[#999999]">WHAT ARE YOU PREPARING FOR?</label>

            <select
              value={exam}
              onChange={(e) => handleExamChange(e.target.value)}
              required
              className={`${inputClass} text-white`}
            >
              <option value="">Select your exam</option>
              {exams.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          {(exam || subjects.length > 0) && (
            <div className="rounded-md border border-[#303030] bg-[#191919] p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-medium tracking-wide text-[#888888]">
                  {editing ? "YOUR SUBJECTS" : "YOUR STARTER SUBJECTS"}
                </p>

                <div className="flex items-center gap-2">
                  {editing && exam && (
                    <button
                      type="button"
                      onClick={() => setSubjects(getDefaultSubjects(exam))}
                      className="flex items-center gap-1 rounded-md border border-[#383838] px-2 py-1 text-[10px] text-[#aaaaaa] transition hover:border-[#D97736] hover:text-[#D97736]"
                    >
                      <RotateCcw size={11} /> Reset to {exam} defaults
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={addSubject}
                    className="flex items-center gap-1 rounded-md bg-[#D97736] px-2 py-1 text-[10px] font-semibold text-white transition hover:bg-[#c66b30]"
                  >
                    <Plus size={11} /> Add
                  </button>
                </div>
              </div>

              <div className="mt-3 space-y-2">
                {subjects.map((subject) => (
                  <div key={subject.id} className="flex items-center gap-2">
                    <input
                      type="color"
                      value={subject.color}
                      onChange={(e) => updateSubject(subject.id, { color: e.target.value })}
                      aria-label="Subject colour"
                      className="h-9 w-9 shrink-0 cursor-pointer rounded-md border border-[#303030] bg-transparent p-0.5"
                    />
                    <input
                      value={subject.name}
                      onChange={(e) => updateSubject(subject.id, { name: e.target.value })}
                      maxLength={30}
                      placeholder="Subject name"
                      aria-label="Subject name"
                      className="h-9 min-w-0 flex-1 rounded-md border border-[#303030] bg-[#141414] px-2.5 text-[12px] uppercase outline-none focus:border-[#D97736]"
                    />
                    <div className="relative shrink-0">
                      <input
                        type="number"
                        min={0}
                        max={24}
                        step={0.5}
                        value={subject.targetHours}
                        onChange={(e) => updateSubject(subject.id, { targetHours: e.target.valueAsNumber || 0 })}
                        aria-label="Daily target in hours"
                        className="h-9 w-[62px] rounded-md border border-[#303030] bg-[#141414] pl-2 pr-5 text-[12px] outline-none focus:border-[#D97736]"
                      />
                      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-[#777777]">h</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeSubject(subject.id)}
                      aria-label={`Remove ${subject.name || "subject"}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#888888] transition hover:bg-red-500/10 hover:text-red-400"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}

                {!subjects.length && (
                  <p className="py-3 text-center text-[11px] text-[#777777]">No subjects yet. Tap Add to create one.</p>
                )}
              </div>

              <p className="mt-3 text-[10px] text-[#777777]">
                {editing
                  ? "Set a daily target in hours for each subject. Renaming a subject starts it fresh: time already logged stays under the old name."
                  : "You can add, rename or remove subjects anytime from your profile."}
              </p>
            </div>
          )}

          <div>
            <label className="mb-2 block text-[11px] text-[#999999]">AGE</label>

            <input
              type="number"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              min={13}
              max={100}
              required
              placeholder="Enter your age"
              className={inputClass}
            />
          </div>

          {error && <p className="rounded-md bg-red-500/10 p-3 text-[12px] text-red-400">{error}</p>}

          <div className="flex gap-3">
            {editing && (
              <button
                type="button"
                onClick={() => router.back()}
                className="h-11 rounded-md border border-[#303030] px-5 text-sm text-[#cccccc] transition hover:border-[#555555]"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={saving || checking || available !== true}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-md bg-[#D97736] text-sm font-semibold text-white transition hover:bg-[#c66b30] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving && <Loader2 size={16} className="animate-spin" />}
              {editing ? "Save changes" : "Complete profile"}
            </button>
          </div>
        </form>

        {!editing && (
          <p className="mt-6 text-center text-[10px] text-[#666666]">
            You can update your profile details later.
          </p>
        )}
      </section>
    </main>
  );
}
