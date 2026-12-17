"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2, Check, X, Plus, Trash2, RotateCcw, User, GraduationCap, Target, Clock,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Mode = "setup" | "edit";

// Extra fields saved on a subject (like `seconds`) are preserved through the index signature
type Subject = { id: number; name: string; color: string; targetHours: number; [key: string]: unknown };
type SubjectTemplate = { name: string; color: string; targetHours: number };

// ---------- Exams (worldwide). `value` is what gets saved in profiles.exam ----------
const EXAM_GROUPS: { label: string; exams: string[] }[] = [
  { label: "India", exams: ["JEE", "NEET", "UPSC", "GATE", "CAT", "CUET", "SSC", "Banking", "CLAT", "CA", "Board exams (CBSE / ICSE / State)"] },
  { label: "United States", exams: ["SAT", "ACT", "AP exams", "GRE", "GMAT", "MCAT", "LSAT", "USMLE", "NCLEX", "Bar exam", "CPA"] },
  { label: "United Kingdom & International", exams: ["GCSE", "A-Levels", "IB Diploma", "IELTS", "TOEFL", "UCAT", "PLAB"] },
  { label: "Other regions", exams: ["Gaokao", "Korean CSAT", "Baccalauréat", "Abitur", "Entrance exams (other)"] },
  { label: "General", exams: ["College / University", "Language learning", "Coding / Self-study", "Other"] },
];
const EXAMS = EXAM_GROUPS.flatMap((g) => g.exams);

const COLORS = ["#2196F3", "#22C55E", "#FF7628", "#A78BFA", "#F59E0B", "#14B8A6", "#EC4899", "#EF4444"];

const t = (name: string, i: number, targetHours = 1): SubjectTemplate => ({ name, color: COLORS[i % COLORS.length], targetHours });
const list = (names: string[], hours?: number[]) => names.map((n, i) => t(n, i, hours?.[i] ?? 1));

const EXAM_DEFAULT_SUBJECTS: Record<string, SubjectTemplate[]> = {
  JEE: list(["PHYSICS", "CHEMISTRY", "MATHEMATICS"], [1, 1, 2]),
  NEET: list(["PHYSICS", "CHEMISTRY", "BIOLOGY"], [1, 1, 2]),
  UPSC: list(["POLITY", "HISTORY", "GEOGRAPHY", "ECONOMY", "ENVIRONMENT", "CURRENT AFFAIRS"]),
  GATE: list(["ENGINEERING MATHEMATICS", "GENERAL APTITUDE", "CORE SUBJECT"], [1, 1, 2]),
  CAT: list(["QUANTITATIVE APTITUDE", "VARC", "DILR"]),
  CUET: list(["LANGUAGE", "DOMAIN SUBJECTS", "GENERAL TEST"], [1, 2, 1]),
  SSC: list(["QUANTITATIVE APTITUDE", "REASONING", "ENGLISH", "GENERAL AWARENESS"]),
  Banking: list(["QUANTITATIVE APTITUDE", "REASONING", "ENGLISH", "BANKING AWARENESS"]),
  CLAT: list(["LEGAL REASONING", "LOGICAL REASONING", "ENGLISH", "CURRENT AFFAIRS", "QUANTITATIVE"]),
  CA: list(["ACCOUNTING", "LAW", "TAXATION", "AUDIT"]),
  SAT: list(["MATH", "READING & WRITING"], [1, 1]),
  ACT: list(["ENGLISH", "MATH", "READING", "SCIENCE"]),
  GRE: list(["QUANT", "VERBAL", "WRITING"]),
  GMAT: list(["QUANT", "VERBAL", "DATA INSIGHTS"]),
  MCAT: list(["BIO / BIOCHEM", "CHEM / PHYSICS", "PSYCH / SOC", "CARS"]),
  LSAT: list(["LOGICAL REASONING", "READING COMPREHENSION", "LOGIC GAMES"]),
  IELTS: list(["LISTENING", "READING", "WRITING", "SPEAKING"]),
  TOEFL: list(["READING", "LISTENING", "SPEAKING", "WRITING"]),
  "A-Levels": list(["SUBJECT 1", "SUBJECT 2", "SUBJECT 3"]),
  "IB Diploma": list(["HL SUBJECT 1", "HL SUBJECT 2", "SL SUBJECT", "THEORY OF KNOWLEDGE"]),
  "College / University": list(["SUBJECT 1", "SUBJECT 2", "SUBJECT 3"]),
  "Coding / Self-study": list(["DSA", "PROJECTS", "THEORY"]),
};
const FALLBACK_SUBJECTS = list(["SUBJECT 1", "SUBJECT 2", "SUBJECT 3"]);

function getDefaultSubjects(exam: string): Subject[] {
  return (EXAM_DEFAULT_SUBJECTS[exam] ?? FALLBACK_SUBJECTS).map((subject, index) => ({
    id: index + 1,
    ...subject,
    seconds: 0,
  }));
}

// ---------- Other option lists ----------
const EDUCATION_LEVELS = [
  "Middle school", "High school", "Gap year / Repeating", "Undergraduate",
  "Postgraduate", "Working professional", "Other",
];

const COUNTRY_CODES =
  "AF AX AL DZ AS AD AO AI AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BA BW BR IO BN BG BF BI KH CM CA CV KY CF TD CL CN CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI XK KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU MK MP NO OM PK PW PS PA PG PY PE PH PL PT PR QA RE RO RU RW WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA AE GB US UY UZ VU VA VE VN VG VI WF YE ZM ZW".split(" ");

function buildCountries(): { code: string; name: string }[] {
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    return COUNTRY_CODES
      .map((code) => ({ code, name: names.of(code) ?? code }))
      .filter((c) => c.name !== c.code)
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return COUNTRY_CODES.map((code) => ({ code, name: code }));
  }
}

function buildTimezones(): string[] {
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
    if (supported) return supported("timeZone");
  } catch { /* fall through */ }
  return ["UTC", "Asia/Kolkata", "Asia/Dubai", "Europe/London", "America/New_York", "America/Los_Angeles", "Australia/Sydney"];
}

// Country and time zone lists come from the browser's Intl data, which differs between the server (Node) and
// the browser (e.g. "Falkland Islands" vs "Falkland Islands (Islas Malvinas)"). To avoid a hydration mismatch,
// the server and the first client render use an empty list; the real list appears right after hydration.
type Country = { code: string; name: string };
const NO_COUNTRIES: Country[] = [];
const NO_TIMEZONES: string[] = [];
let countriesCache: Country[] | null = null;
let timezonesCache: string[] | null = null;
const subscribeNothing = () => () => {};
const getCountriesClient = () => (countriesCache ??= buildCountries());
const getTimezonesClient = () => (timezonesCache ??= buildTimezones());
const getCountriesServer = () => NO_COUNTRIES;
const getTimezonesServer = () => NO_TIMEZONES;

function detectTimezone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; }
}

const thisYear = new Date().getFullYear();
const EXAM_YEARS = Array.from({ length: 8 }, (_, i) => thisYear + i);

// ---------- Styles ----------
const inputClass =
  "h-11 w-full rounded-lg border border-[#303030] bg-[#191919] px-3 text-sm outline-none transition focus:border-[#D97736] focus:ring-2 focus:ring-[#D97736]/20";
const labelClass = "mb-2 block text-[11px] font-medium tracking-wide text-[#999999]";
const hintClass = "mt-2 text-[10px] text-[#777777]";

function Section({ icon, title, subtitle, children }: { icon: ReactNode; title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#262626] bg-[#151515] p-5">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#D97736]/10 text-[#D97736]">{icon}</span>
        <div>
          <h2 className="text-[14px] font-semibold text-[#ececec]">{title}</h2>
          {subtitle && <p className="text-[11px] text-[#808080]">{subtitle}</p>}
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

// Columns added by the profile upgrade. If the SQL migration has not been run yet, saving falls back to the core fields.
const EXTENDED_COLUMNS = ["country", "timezone", "education_level", "exam_year"] as const;

export default function ProfileForm({ mode }: { mode: Mode }) {
  const editing = mode === "edit";
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const countries = useSyncExternalStore(subscribeNothing, getCountriesClient, getCountriesServer);
  const timezones = useSyncExternalStore(subscribeNothing, getTimezonesClient, getTimezonesServer);

  const [userId, setUserId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [originalUsername, setOriginalUsername] = useState("");
  const [exam, setExam] = useState("");
  const [customExam, setCustomExam] = useState("");
  const [age, setAge] = useState("");
  const [country, setCountry] = useState("");
  const [timezone, setTimezone] = useState("");
  const [educationLevel, setEducationLevel] = useState("");
  const [examYear, setExamYear] = useState("");
  const [subjects, setSubjects] = useState<Subject[]>([]);

  const [loading, setLoading] = useState(editing);
  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isOther = exam === "Other";
  const savedExam = isOther ? customExam.trim() : exam;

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

      // select("*") so this keeps working before the new columns exist in the database
      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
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
        const savedExamValue: string = profile.exam || "";
        if (savedExamValue && !EXAMS.includes(savedExamValue)) {
          // An exam typed in earlier that is not in the list
          setExam("Other");
          setCustomExam(savedExamValue);
        } else {
          setExam(savedExamValue);
        }
        setAge(profile.age ? String(profile.age) : "");
        setDisplayName(profile.display_name || name);
        setCountry(profile.country || "");
        setTimezone(profile.timezone || detectTimezone());
        setEducationLevel(profile.education_level || "");
        setExamYear(profile.exam_year ? String(profile.exam_year) : "");
        if (Array.isArray(profile.subjects) && profile.subjects.length) {
          setSubjects(profile.subjects as Subject[]);
        } else if (profile.exam) {
          setSubjects(getDefaultSubjects(profile.exam));
        }
      } else {
        setTimezone(detectTimezone());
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
      setError("Please select the exam or goal you're preparing for.");
      return;
    }

    if (isOther && savedExam.length < 2) {
      setError("Please type what you're preparing for.");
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

    const core = {
      id: userId,
      username: cleanUsername,
      display_name: displayName.trim(),
      exam: savedExam,
      age: numericAge,
      subjects: cleanSubjects,
    };
    const extended = {
      country: country || null,
      timezone: timezone || null,
      education_level: educationLevel || null,
      exam_year: examYear ? Number(examYear) : null,
    };

    let { error: saveError } = await supabase.from("profiles").upsert({ ...core, ...extended }, { onConflict: "id" });

    // The database has not been upgraded yet: save the core fields so the user is never blocked.
    const missingColumn =
      saveError &&
      (saveError.code === "PGRST204" || saveError.code === "42703" ||
        EXTENDED_COLUMNS.some((column) => saveError?.message?.includes(column)));
    if (missingColumn) {
      console.warn("Profile columns missing in the database; saved core fields only:", saveError);
      ({ error: saveError } = await supabase.from("profiles").upsert(core, { onConflict: "id" }));
    }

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

  const initial = (displayName.trim() || username || "?").slice(0, 1).toUpperCase();

  return (
    <main className="flex min-h-screen justify-center bg-[#111111] px-5 py-12 text-[#e5e5e5]">
      <div className="w-full max-w-[560px]">
        <p className="text-[13px] font-medium tracking-widest text-[#999999]">TAPASYA</p>

        <div className="mt-4 flex items-center gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#D97736]/15 text-[22px] font-semibold text-[#D97736]">
            {initial}
          </span>
          <div className="min-w-0">
            <h1 className="text-[26px] font-semibold tracking-tight">
              {editing ? "Edit your profile" : "Set up your profile"}
            </h1>
            <p className="truncate text-[13px] text-[#888888]">
              {username ? `@${username}` : editing
                ? "Update your details, exam and subjects anytime."
                : "A few details before you start studying."}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          {/* ---------- About you ---------- */}
          <Section icon={<User size={16} />} title="About you" subtitle="How you appear to others on Tapasya">
            <div>
              <label htmlFor="pf-name" className={labelClass}>DISPLAY NAME</label>
              <input
                id="pf-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                maxLength={50}
                placeholder="Your name"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="pf-username" className={labelClass}>USERNAME</label>
              <div className="relative">
                <input
                  id="pf-username"
                  value={username}
                  onChange={(e) =>
                    setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))
                  }
                  required
                  minLength={3}
                  maxLength={20}
                  placeholder="e.g. ayush_21"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className={`${inputClass} pr-10`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2">
                  {checking && <Loader2 size={16} className="animate-spin text-[#999999]" />}
                  {!checking && available === true && <Check size={17} className="text-green-500" />}
                  {!checking && available === false && <X size={17} className="text-red-500" />}
                </span>
              </div>

              {!checking && available === true ? (
                <p className="mt-2 text-[11px] text-green-500">
                  {editing && username.trim().toLowerCase() === originalUsername.toLowerCase()
                    ? "This is your current username"
                    : "Username available"}
                </p>
              ) : !checking && available === false ? (
                <p className="mt-2 text-[11px] text-red-400">Username is already taken or invalid</p>
              ) : (
                <p className={hintClass}>3–20 characters. Letters, numbers and underscores only.</p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
              <div>
                <label htmlFor="pf-country" className={labelClass}>COUNTRY</label>
                <select
                  id="pf-country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className={`${inputClass} text-white`}
                >
                  <option value="">Select your country</option>
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pf-age" className={labelClass}>AGE</label>
                <input
                  id="pf-age"
                  type="number"
                  inputMode="numeric"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  min={13}
                  max={100}
                  required
                  placeholder="Age"
                  className={inputClass}
                />
              </div>
            </div>
          </Section>

          {/* ---------- Preparation ---------- */}
          <Section icon={<GraduationCap size={16} />} title="What you're studying for" subtitle="We use this to suggest starter subjects">
            <div>
              <label htmlFor="pf-exam" className={labelClass}>EXAM OR GOAL</label>
              <select
                id="pf-exam"
                value={exam}
                onChange={(e) => handleExamChange(e.target.value)}
                required
                className={`${inputClass} text-white`}
              >
                <option value="">Select your exam or goal</option>
                {EXAM_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.exams.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </optgroup>
                ))}
              </select>

              {isOther && (
                <input
                  value={customExam}
                  onChange={(e) => setCustomExam(e.target.value)}
                  maxLength={40}
                  placeholder="Type your exam or goal"
                  aria-label="Your exam or goal"
                  className={`${inputClass} mt-3`}
                />
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pf-level" className={labelClass}>EDUCATION LEVEL</label>
                <select
                  id="pf-level"
                  value={educationLevel}
                  onChange={(e) => setEducationLevel(e.target.value)}
                  className={`${inputClass} text-white`}
                >
                  <option value="">Select (optional)</option>
                  {EDUCATION_LEVELS.map((level) => (
                    <option key={level} value={level}>{level}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pf-year" className={labelClass}>TARGET YEAR</label>
                <select
                  id="pf-year"
                  value={examYear}
                  onChange={(e) => setExamYear(e.target.value)}
                  className={`${inputClass} text-white`}
                >
                  <option value="">Not sure / No date</option>
                  {EXAM_YEARS.map((year) => (
                    <option key={year} value={year}>{year}</option>
                  ))}
                </select>
              </div>
            </div>
          </Section>

          {/* ---------- Subjects ---------- */}
          {(exam || subjects.length > 0) && (
            <Section
              icon={<Target size={16} />}
              title={editing ? "Your subjects" : "Your starter subjects"}
              subtitle="Set a daily target in hours for each subject"
            >
              <div className="flex items-center justify-end gap-2">
                {editing && exam && (
                  <button
                    type="button"
                    onClick={() => setSubjects(getDefaultSubjects(exam))}
                    className="flex items-center gap-1 rounded-md border border-[#383838] px-2 py-1 text-[10px] text-[#aaaaaa] transition hover:border-[#D97736] hover:text-[#D97736]"
                  >
                    <RotateCcw size={11} /> Reset to {savedExam || exam} defaults
                  </button>
                )}
                <button
                  type="button"
                  onClick={addSubject}
                  className="flex items-center gap-1 rounded-md bg-[#D97736] px-2.5 py-1 text-[10px] font-semibold text-white transition hover:bg-[#c66b30]"
                >
                  <Plus size={11} /> Add subject
                </button>
              </div>

              <div className="space-y-2">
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
                  <p className="py-3 text-center text-[11px] text-[#777777]">No subjects yet. Tap Add subject to create one.</p>
                )}
              </div>

              <p className="text-[10px] text-[#777777]">
                {editing
                  ? "Renaming a subject starts it fresh: time already logged stays under the old name."
                  : "You can add, rename or remove subjects anytime from your profile."}
              </p>
            </Section>
          )}

          {/* ---------- Time zone ---------- */}
          <Section icon={<Clock size={16} />} title="Time zone" subtitle="Detected automatically. Change it if it looks wrong">
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              aria-label="Time zone"
              className={`${inputClass} text-white`}
            >
              {timezone && !timezones.includes(timezone) && <option value={timezone}>{timezone}</option>}
              {!timezone && <option value="">Select your time zone</option>}
              {timezones.map((zone) => (
                <option key={zone} value={zone}>{zone.replace(/_/g, " ")}</option>
              ))}
            </select>
          </Section>

          {error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-[12px] text-red-400">{error}</p>}

          <div className="flex gap-3">
            {editing && (
              <button
                type="button"
                onClick={() => router.back()}
                className="h-11 rounded-lg border border-[#303030] px-5 text-sm text-[#cccccc] transition hover:border-[#555555]"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={saving || checking || available !== true}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#D97736] text-sm font-semibold text-white transition hover:bg-[#c66b30] disabled:cursor-not-allowed disabled:opacity-40"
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
      </div>
    </main>
  );
}
