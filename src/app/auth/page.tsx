"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Mail,
  Loader2,
  Eye,
  EyeOff,
  ChevronDown,
  Timer,
  Users,
  Globe2,
  CalendarDays,
  BarChart3,
  MessageSquare,
  Radio,
  Coffee,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Screen = "welcome" | "methods" | "email";
type AuthMode = "signin" | "signup";

// Flip to true when you want email auth visible on the welcome screen again.
const ENABLE_EMAIL_AUTH = false;

/* ------------------------------------------------------------------ */
/* Friendly error messages                                             */
/* ------------------------------------------------------------------ */
function friendlyError(raw?: string | null): string {
  if (!raw) return "Something went wrong. Please try again.";
  const msg = raw.toLowerCase();

  if (msg.includes("invalid login credentials"))
    return "That email and password don't match. Try again or create an account.";
  if (msg.includes("email not confirmed"))
    return "Please confirm your email first — check your inbox for the link.";
  if (msg.includes("already registered") || msg.includes("already exists"))
    return "An account with this email already exists. Try signing in instead.";
  if (msg.includes("rate limit") || msg.includes("too many"))
    return "Too many attempts. Please wait a minute and try again.";
  if (msg.includes("password should be at least"))
    return "Your password needs at least 6 characters.";
  if (msg.includes("unable to validate email") || msg.includes("invalid email"))
    return "That email address doesn't look right.";
  if (msg.includes("fetch") || msg.includes("network"))
    return "Couldn't reach the server. Check your connection and try again.";
  if (msg.includes("access_denied") || msg.includes("cancel"))
    return "Google sign-in was cancelled.";

  return raw;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.72 7.18l7.62 5.91c4.45-4.1 7.14-10.14 7.14-17.56Z"
      />
      <path
        fill="#FBBC05"
        d="M10.54 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.88.93 7.55 2.56 10.78l7.98-6.19Z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.9-5.89l-7.62-5.91c-2.12 1.43-4.84 2.28-8.28 2.28-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* STUDY SCENE: a boy studying under a flickering lamp (SVG + CSS)     */
/* (unchanged)                                                         */
/* ------------------------------------------------------------------ */
function StudyScene() {
  return (
    <div
      className="scene"
      role="img"
      aria-label="A boy studying late at night under a flickering desk lamp"
    >
      <div className="room-glow" />
      <svg
        viewBox="0 0 360 320"
        className="h-full w-full overflow-visible"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="cone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFD58A" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#FFB45A" stopOpacity="0.04" />
          </linearGradient>
          <radialGradient id="warm" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0%" stopColor="#FFC670" stopOpacity="0.30" />
            <stop offset="100%" stopColor="#FFC670" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="metal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFF0D5" />
            <stop offset="100%" stopColor="#B88B58" />
          </linearGradient>
          <filter id="blur6">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>

        {/* window + night sky */}
        <rect x="14" y="14" width="84" height="92" rx="4" fill="#0B1022" stroke="#2A3050" strokeWidth="3" />
        <path d="M68 34a14 14 0 1 0 12 22a11 11 0 1 1 -12 -22Z" fill="#F3E7C4" />
        <circle className="star s1" cx="30" cy="34" r="1.5" fill="#fff" />
        <circle className="star s2" cx="46" cy="70" r="1.2" fill="#fff" />
        <circle className="star s3" cx="82" cy="82" r="1.4" fill="#fff" />
        <circle className="star s4" cx="28" cy="88" r="1" fill="#fff" />
        <path d="M56 14V106M14 60H98" stroke="#2A3050" strokeWidth="3" />

        {/* floor */}
        <ellipse cx="180" cy="302" rx="170" ry="9" fill="#1A1613" />

        {/* desk (behind the boy's legs) */}
        <rect x="106" y="208" width="6" height="92" fill="#3A2A1E" />
        <rect x="334" y="208" width="8" height="92" fill="#3A2A1E" />
        <rect x="104" y="200" width="244" height="9" rx="2" fill="#6B4A32" />
        <rect x="104" y="200" width="244" height="2.5" rx="1" fill="#8A6444" />

        {/* chair */}
        <rect x="24" y="148" width="11" height="98" rx="5" fill="#3B2F28" />
        <rect x="28" y="240" width="70" height="11" rx="5" fill="#4A3B32" />
        <rect x="60" y="251" width="5" height="36" fill="#2B2420" />
        <path d="M38 291H86" stroke="#2B2420" strokeWidth="4" strokeLinecap="round" />
        <circle cx="40" cy="296" r="4" fill="#1F1A17" />
        <circle cx="84" cy="296" r="4" fill="#1F1A17" />

        {/* boy: legs (jeans + sneaker) */}
        <path d="M68 238 L134 236" stroke="#2A3654" strokeWidth="17" strokeLinecap="round" />
        <path d="M70 231 L130 229" stroke="#3A4870" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
        <path d="M136 238 L143 287" stroke="#2A3654" strokeWidth="14" strokeLinecap="round" />
        <path className="rim" d="M142 242 L148 284" stroke="#7D8CB8" strokeWidth="2" strokeLinecap="round" opacity="0.55" />
        <path d="M134 291C134 285 140 283 147 284L161 288C167 290 167 297 161 297H136C134 297 133 294 134 291Z" fill="#ECE6DA" />
        <path d="M134 296.5H163" stroke="#B9B2A4" strokeWidth="2" strokeLinecap="round" />
        <path d="M146 287L150 285M151 288L155 286" stroke="#B9B2A4" strokeWidth="1.2" strokeLinecap="round" />

        {/* boy: hoodie */}
        <path d="M84 153C86 141 98 135 108 139C104 143 100 148 98 153Z" fill="#9C4519" />
        <path d="M58 246C50 222 52 188 70 166C80 154 94 147 108 148C118 149 122 158 120 170C118 186 110 204 104 222C100 232 96 240 94 246Z" fill="#B8541E" />
        <path d="M58 246C50 222 52 188 70 166C66 188 66 220 73 246Z" fill="#8E3F17" opacity="0.65" />
        <path d="M61 240H95" stroke="#8E3F17" strokeWidth="3" strokeLinecap="round" />
        <path d="M113 152L115 168M117 151L119 165" stroke="#F3D2AE" strokeWidth="1.4" strokeLinecap="round" />
        <path className="rim" d="M120 168C118 186 110 204 104 222" stroke="#FFB070" strokeWidth="3" strokeLinecap="round" />

        {/* boy: head (nods slowly) */}
        <g className="head">
          {/* neck */}
          <path d="M109 133L118 133L119.5 151L110 151Z" fill="#B97D52" />
          {/* face in profile */}
          <path d="M110 112C112 100 126 96 136 102C142 106 144 112 144 118L147.5 124C148.3 125.7 146.5 127 144.3 127L144.3 130C144.3 134.5 141 138 136 139L128 140C118 140 109 132 108 122Z" fill="#E0A878" />
          <path d="M112 130C117 138 125 141 133 140C124 137 117 132 114 124Z" fill="#C98A5C" opacity="0.55" />
          <circle cx="133" cy="128" r="3" fill="#E8866A" opacity="0.28" />
          {/* hair */}
          <path d="M106 122C100 108 108 94 122 92C132 90 142 96 144 106C138 102 130 104 126 108C122 106 116 108 114 114C113 118 112 122 112 128C110 128 107 126 106 122Z" fill="#1C130E" />
          <path d="M121 93C122 86 129 85 131 90C133 86 140 87 141 93Z" fill="#1C130E" />
          <path d="M135 100C140 103 143 108 142 113C140 109 136 107 131 105Z" fill="#1C130E" />
          <path className="rim" d="M131 92C138 94 143 99 144.5 106" stroke="#8A6248" strokeWidth="1.6" strokeLinecap="round" />
          {/* ear */}
          <ellipse cx="115.5" cy="124" rx="4" ry="5.5" fill="#D49668" />
          <path d="M116.5 121.5C114.5 122.5 114.5 125.5 116.5 126.5" stroke="#B9784C" strokeWidth="1.2" strokeLinecap="round" />
          {/* brow, eye (looking down at the notebook), glasses */}
          <path d="M131 111.5Q135 109.5 139.5 111.5" stroke="#1C130E" strokeWidth="1.7" strokeLinecap="round" />
          <ellipse className="blink" cx="136.5" cy="118" rx="1.5" ry="1.8" fill="#1C130E" />
          <path d="M133.5 116.3Q136.5 115.2 139.5 116.8" stroke="#1C130E" strokeWidth="1.1" strokeLinecap="round" />
          <circle cx="136.5" cy="117.5" r="4.6" stroke="#3A2A20" strokeWidth="1.3" fill="#FFE9C4" fillOpacity="0.12" />
          <path d="M131.9 117L117.5 120.5" stroke="#3A2A20" strokeWidth="1.2" strokeLinecap="round" />
          <path className="rim" d="M138.3 114.4L139.8 116" stroke="#FFF6E0" strokeWidth="1.2" strokeLinecap="round" />
          {/* mouth + lamp-lit edge of the face */}
          <path d="M139 133.2Q141 133.8 142.2 132.6" stroke="#9C6240" strokeWidth="1.2" strokeLinecap="round" />
          <path className="rim" d="M143.5 111C145 116 146.5 121 147.5 124" stroke="#FFD7A8" strokeWidth="1.5" strokeLinecap="round" opacity="0.9" />
        </g>
        {/* hoodie collar sits over the neck */}
        <path d="M99 153C103 144 116 141 124 150C118 155 107 156 99 153Z" fill="#A84B1A" />
        <path className="rim" d="M116 144C120 145 123 147 124 150" stroke="#FFB070" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />

        {/* notebook */}
        <path d="M148 200L160 190H236L226 200Z" fill="#F3E6CC" />
        <path d="M168 195H222M172 198H214" stroke="#C9B48C" strokeWidth="1" />
        <path className="page-glow" d="M148 200L160 190H236L226 200Z" fill="#FFD58A" />

        {/* boy: writing arm (upper arm + bent forearm, hand holding the pen) */}
        <path d="M106 160L131 192" stroke="#B8541E" strokeWidth="13" strokeLinecap="round" />
        <path className="rim" d="M113 157L136 187" stroke="#FFB070" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
        <g className="writing">
          <path d="M131 192L161 194" stroke="#C9622B" strokeWidth="11" strokeLinecap="round" />
          <path d="M160 189L160.5 199" stroke="#8E3F17" strokeWidth="3" strokeLinecap="round" />
          <path d="M163 189.5C169 187 176.5 189 177.5 194C178.3 198 174.5 200.5 169 200C165 199.8 162.8 197 163 194Z" fill="#E0A878" />
          <path d="M171 190C173.5 186.5 178 187 178.5 190.5" stroke="#E0A878" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M181.5 180.5L171.5 197.5" stroke="#2B2B2B" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M181.5 180.5L179.8 183.4" stroke="#FF7628" strokeWidth="2.6" strokeLinecap="round" />
          <path className="rim" d="M170 188.5C173 187.8 176 189 177 191" stroke="#FFD7A8" strokeWidth="1.2" strokeLinecap="round" opacity="0.9" />
        </g>

        {/* mug + steam */}
        <rect x="262" y="180" width="18" height="20" rx="3" fill="#E8DCC4" />
        <path d="M280 185c8 0 8 10 0 10" stroke="#E8DCC4" strokeWidth="2.5" />
        <path className="steam st1" d="M267 176c-4-6 4-8 0-14" stroke="#CFC6B4" strokeWidth="2" strokeLinecap="round" />
        <path className="steam st2" d="M275 176c-4-6 4-8 0-14" stroke="#CFC6B4" strokeWidth="2" strokeLinecap="round" />

        {/* lamp light cone + dust */}
        <path className="beam" d="M196 86L226 104L270 200L130 200Z" fill="url(#cone)" filter="url(#blur6)" />
        <circle className="mote m1" cx="190" cy="140" r="1.6" fill="#FFE2A8" />
        <circle className="mote m2" cx="215" cy="160" r="1.3" fill="#FFE2A8" />
        <circle className="mote m3" cx="170" cy="170" r="1.5" fill="#FFE2A8" />

        {/* desk lamp: fixed base + subtly moving upper assembly */}
        <ellipse cx="304" cy="199" rx="26" ry="6" fill="#A77C4E" />
        <path d="M304 196L280 132" stroke="url(#metal)" strokeWidth="9" strokeLinecap="round" />
        <circle cx="280" cy="132" r="8" fill="#D9B887" />
        <circle cx="280" cy="132" r="3" fill="#FFF0D5" />
        <g className="lamp-upper">
          <path d="M280 132L246 74" stroke="url(#metal)" strokeWidth="8" strokeLinecap="round" />
          <path d="M196 86C190 62 214 40 240 48C256 54 250 84 226 104Z" fill="#F4DDB0" />
          <path d="M196 86L226 104" stroke="#2A2118" strokeWidth="4" strokeLinecap="round" />
          <path d="M201 88C211 80 222 75 236 73" stroke="#FFF0D5" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
          <circle className="bulb" cx="211" cy="96" r="5" fill="#FFF3C9" />
        </g>

        {/* warm ambient light over the whole scene */}
        <ellipse className="ambient" cx="190" cy="140" rx="190" ry="150" fill="url(#warm)" pointerEvents="none" />
      </svg>

      <style jsx>{`
        .scene {
          position: relative;
          width: min(520px, 94vw);
          aspect-ratio: 360 / 320;
        }
        .room-glow {
          position: absolute;
          inset: -20% -10%;
          background: radial-gradient(
            closest-side at 58% 42%,
            rgba(255, 170, 80, 0.16),
            transparent 70%
          );
          animation: flicker 4.6s infinite;
          pointer-events: none;
        }
        svg :global(*) {
          transform-box: fill-box;
        }
        .head {
          transform-box: view-box;
          transform-origin: 113px 150px;
          animation: nod 6s ease-in-out infinite;
        }
        .writing {
          animation: write 1.3s ease-in-out infinite;
        }
        .blink {
          animation: blink 5s infinite;
          transform-origin: center;
        }
        .beam,
        .bulb,
        .page-glow,
        .ambient,
        .rim {
          animation: flicker 4.6s infinite;
        }
        .lamp-upper {
          transform-box: view-box;
          transform-origin: 280px 132px;
          animation: lamp-adjust 6.5s ease-in-out infinite;
        }
        .page-glow {
          opacity: 0.25;
        }
        .star {
          animation: twinkle 3s ease-in-out infinite;
        }
        .s2 { animation-delay: 0.8s; }
        .s3 { animation-delay: 1.6s; }
        .s4 { animation-delay: 2.2s; }
        .steam {
          opacity: 0;
          animation: steam 3.2s ease-out infinite;
        }
        .st2 { animation-delay: 1.4s; }
        .mote {
          animation: drift 7s ease-in-out infinite;
        }
        .m2 { animation-delay: 2s; }
        .m3 { animation-delay: 4s; }

        @keyframes flicker {
          0%, 100% { opacity: 1; }
          6% { opacity: 0.82; }
          9% { opacity: 1; }
          47% { opacity: 0.94; }
          50% { opacity: 0.5; }
          52% { opacity: 0.95; }
          55% { opacity: 0.62; }
          58% { opacity: 1; }
          82% { opacity: 0.9; }
        }
        @keyframes lamp-adjust {
          0%, 100% { transform: rotate(0deg); }
          32% { transform: rotate(-1.6deg); }
          68% { transform: rotate(1deg); }
        }
        @keyframes nod {
          0%, 100% { transform: rotate(0deg); }
          45% { transform: rotate(5deg); }
          70% { transform: rotate(2deg); }
        }
        @keyframes write {
          0%, 100% { transform: translate(0, 0); }
          25% { transform: translate(4px, 0.5px); }
          50% { transform: translate(1px, 0); }
          75% { transform: translate(6px, 0.5px); }
        }
        @keyframes blink {
          0%, 94%, 100% { transform: scaleY(1); }
          97% { transform: scaleY(0.1); }
        }
        @keyframes twinkle {
          0%, 100% { opacity: 0.25; }
          50% { opacity: 1; }
        }
        @keyframes steam {
          0% { opacity: 0; transform: translateY(6px); }
          30% { opacity: 0.7; }
          100% { opacity: 0; transform: translateY(-14px); }
        }
        @keyframes drift {
          0%, 100% { transform: translate(0, 0); opacity: 0; }
          30% { opacity: 0.9; }
          60% { transform: translate(10px, -14px); opacity: 0.6; }
        }
        @media (prefers-reduced-motion: reduce) {
          * { animation: none !important; }
          .steam { opacity: 0.4; }
        }
      `}</style>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */
function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="mt-3 rounded-[7px] border border-red-500/20 bg-red-500/10 px-3 py-2.5 text-center text-[12px] leading-5 text-red-300"
    >
      {children}
    </p>
  );
}

function SuccessNote({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="mt-3 rounded-[7px] border border-green-500/20 bg-green-500/10 px-3 py-2.5 text-center text-[12px] leading-5 text-green-300"
    >
      {children}
    </p>
  );
}

/** Same look as the welcome screen's right column, for the inner screens. */
function AuthShell({
  onBack,
  eyebrow,
  title,
  subtitle,
  children,
}: {
  onBack: () => void;
  eyebrow: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section className="relative flex min-h-[100svh] flex-col px-6 pb-10">
      <header className="flex items-center justify-between pt-6 sm:pt-8">
        <button
          onClick={onBack}
          className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-[#aaaaaa] transition hover:bg-[#1c1c1c] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff7628]"
          aria-label="Go back"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="text-[15px] font-[650] tracking-[-0.04em] text-[#e9e4dc]">
          tapasya<span className="text-[#ff7628]">.</span>
        </div>
        <div className="h-10 w-10" aria-hidden="true" />
      </header>

      <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-10">
        <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-[#ff7628]">
          {eyebrow}
        </p>
        <h1 className="text-[32px] font-semibold leading-[1.1] tracking-[-0.04em] text-[#f1eee9]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-3 text-[14px] leading-6 text-[#92908c]">{subtitle}</p>
        )}
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}

const inputClass =
  "h-[48px] w-full rounded-[7px] border border-[#2c2c2c] bg-[#171717] px-3.5 text-[14px] text-white outline-none transition placeholder:text-[#5f5f5f] hover:border-[#3a3a3a] focus:border-[#ff7628] focus:ring-2 focus:ring-[#ff7628]/20";

const labelClass =
  "mb-2 block text-[11px] font-medium uppercase tracking-[0.12em] text-[#8f8f8f]";

const outlineBtn =
  "relative flex h-[48px] w-full items-center justify-center rounded-[7px] border border-[#292929] text-[13px] font-medium text-[#cfcfcf] transition hover:border-[#3a3a3a] hover:bg-[#1c1c1c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff7628] disabled:cursor-not-allowed disabled:opacity-50";

/* ------------------------------------------------------------------ */
/* FEATURES: slides up over the welcome screen as you scroll.          */
/* Each feature is shown as a mini version of the real app screen.     */
/* All names and numbers in the previews are demo data.                */
/* ------------------------------------------------------------------ */
const LAMP_COLORS = { green: "#2fc75a", yellow: "#f5b800", red: "#ff5548", off: "#8a8a8a" };

function MiniLamp({ color, active }: { color: string; active: boolean }) {
  return (
    <div className="tp-lamp">
      {active && <div className="tp-lamp-glow" style={{ backgroundColor: color }} />}
      <svg viewBox="0 0 88 88" fill="none" aria-hidden="true">
        {active && <path d="M27 25 L61 25 L76 76 L12 76 Z" fill={color} fillOpacity="0.18" />}
        <path d="M31 13 H57 L63 32 H25 L31 13Z" fill={active ? color : "transparent"} stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M44 32 L44 61 L26 61 L26 72" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M26 72 H66" stroke={color} strokeWidth="3" strokeLinecap="round" />
        {active && <path d="M35 20 H53" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.8" />}
      </svg>
    </div>
  );
}

function Showcase({
  icon: Icon,
  eyebrow,
  title,
  body,
  points,
  flip = false,
  children,
}: {
  icon: typeof Timer;
  eyebrow: string;
  title: ReactNode;
  body: string;
  points: string[];
  flip?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`tp-show ${flip ? "is-flip" : ""}`}>
      <div className="tp-copy tp-reveal">
        <p className="tp-tag">
          <Icon size={14} /> {eyebrow}
        </p>
        <h3>{title}</h3>
        <p className="tp-body">{body}</p>
        <ul className="tp-points">
          {points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
      <div className="tp-screen tp-reveal" style={{ ["--d" as string]: "120ms" }} aria-hidden="true">
        <div className="tp-screen-bar">
          <span />
          <span />
          <span />
          <em>tapasya.study</em>
        </div>
        <div className="tp-screen-body">{children}</div>
      </div>
    </div>
  );
}

function FeaturesSection({
  onStart,
  loading,
}: {
  onStart: () => void;
  loading: boolean;
}) {
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    // Reveal blocks as they enter the viewport.
    const items = Array.from(root.querySelectorAll<HTMLElement>(".tp-reveal"));
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let io: IntersectionObserver | null = null;
    if (reduce || !("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("is-in"));
    } else {
      io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-in");
              io?.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
      );
      items.forEach((el) => io!.observe(el));
    }

    // Push the welcome screen back slightly while this sheet slides over it.
    const docEl = document.documentElement;
    let frame = 0;
    function onScroll() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const p = Math.min(1, Math.max(0, window.scrollY / window.innerHeight));
        docEl.style.setProperty("--intro-p", p.toFixed(3));
      });
    }
    if (!reduce) {
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
    }

    return () => {
      io?.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      docEl.style.removeProperty("--intro-p");
    };
  }, []);

  const ticks = Array.from({ length: 60 }, (_, i) => i);
  const week = [
    ["Mon", "30", "done"],
    ["Tue", "1", ""],
    ["Wed", "2", ""],
    ["Thu", "3", "today"],
    ["Fri", "4", ""],
    ["Sat", "5", ""],
    ["Sun", "6", ""],
  ];

  return (
    <section id="features" ref={rootRef} className="tp-features" aria-labelledby="tp-features-title">
      <div className="tp-handle" aria-hidden="true" />

      <div className="tp-wrap">
        <header className="tp-head tp-reveal">
          <p className="tp-eyebrow">What&apos;s inside</p>
          <h2 id="tp-features-title">
            Everything you need to <em>show up</em>, every single day.
          </h2>
          <p className="tp-lede">
            Your timer, your planner and your study partners in one quiet place.
            Here&apos;s a look at what you get the moment you sign in.
          </p>
        </header>

        {/* 1. TIMER */}
        <Showcase
          icon={Timer}
          eyebrow="Timer"
          title={<>A timer for every <span>subject.</span></>}
          body="Add your subjects, give each one a daily goal and hit Start. The big ring fills as your day adds up."
          points={[
            "Separate clock for every subject",
            "Daily goal with time remaining",
            "Progress bar on each subject card",
          ]}
        >
          <div className="m-hero">
            <div className="m-ring">
              <svg viewBox="0 0 160 160">
                {ticks.map((i) => (
                  <line
                    key={i}
                    x1="80"
                    y1="4"
                    x2="80"
                    y2={i % 5 === 0 ? "10" : "8"}
                    transform={`rotate(${i * 6} 80 80)`}
                    stroke="#3a3330"
                    strokeWidth="1"
                  />
                ))}
                <defs>
                  <linearGradient id="tp-ring" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#ff8a3d" />
                    <stop offset="100%" stopColor="#f6b08a" />
                  </linearGradient>
                </defs>
                <circle cx="80" cy="80" r="62" stroke="#2a2420" strokeWidth="9" fill="#141210" />
                <circle className="m-ring-fill" cx="80" cy="80" r="62" stroke="url(#tp-ring)" strokeWidth="9" fill="none" strokeLinecap="round" transform="rotate(-90 80 80)" />
              </svg>
              <div className="m-ring-text">
                <small>THU, 12/03</small>
                <b>2:31:20</b>
                <small>STUDIED TODAY</small>
              </div>
            </div>
            <div className="m-hero-side">
              <span className="m-pill">LATE NIGHT FOCUS</span>
              <p className="m-big">
                100%<small> of daily goal</small>
              </p>
              <p className="m-note">Daily goal complete. Brilliant work! 🎉</p>
              <div className="m-stats">
                <div>
                  <small>DAILY GOAL</small>
                  <b>1h 30m</b>
                </div>
                <div>
                  <small>REMAINING</small>
                  <b>0m</b>
                </div>
              </div>
            </div>
          </div>
          <div className="m-subjects">
            {[
              { l: "D", n: "dsa", g: "1h", t: "0:08:44", p: 14, left: "51m left", c: "#5b9bf5" },
              { l: "C", n: "CODING", g: "1h", t: "0:23:25", p: 39, left: "36m left", c: "#5fcf72" },
              { l: "O", n: "OS", g: "2h", t: "1:51:27", p: 92, left: "8m left", c: "#f07b7b" },
            ].map((s) => (
              <div key={s.n} className="m-subject" style={{ ["--c" as string]: s.c }}>
                <div className="m-subject-top">
                  <span className="m-letter">{s.l}</span>
                  <div>
                    <b>{s.n}</b>
                    <small>Daily goal · {s.g}</small>
                  </div>
                </div>
                <div className="m-subject-mid">
                  <strong>{s.t}</strong>
                  <span className="m-start">▶ Start</span>
                </div>
                <div className="m-track">
                  <span style={{ width: `${s.p}%` }} />
                </div>
                <div className="m-subject-foot">
                  <small>{s.p}% done</small>
                  <small>{s.left}</small>
                </div>
              </div>
            ))}
          </div>
        </Showcase>

        {/* 2. TO-DO */}
        <Showcase
          flip
          icon={CalendarDays}
          eyebrow="To-Do & Calendar"
          title={<>Plan the week. <span>Work the plan.</span></>}
          body="Every subject gets its own task list. Pick a day on the week strip, plan something, and tick it off when it's done."
          points={[
            "Tasks grouped by subject",
            "Week view with today highlighted",
            "Synced to your account on every device",
          ]}
        >
          <div className="m-today">
            <div>
              <small className="m-orange">Today</small>
              <b>December 3</b>
              <small>1 task left. Keep going!</small>
              <span className="m-btn">+ Add task</span>
            </div>
            <div className="m-mini-ring">
              <svg viewBox="0 0 60 60">
                <circle cx="30" cy="30" r="24" stroke="#2e2a27" strokeWidth="5" fill="none" />
                <circle className="m-mini-fill" cx="30" cy="30" r="24" stroke="#ff7628" strokeWidth="5" fill="none" strokeLinecap="round" transform="rotate(-90 30 30)" />
              </svg>
              <b>50%</b>
            </div>
          </div>
          <div className="m-week">
            <div className="m-week-head">
              <b>Nov 30 – Dec 6</b>
              <span>‹ Today ›</span>
            </div>
            <div className="m-days">
              {week.map(([d, n, s]) => (
                <div key={d} className={`m-day ${s === "today" ? "is-today" : ""}`}>
                  <small>{d}</small>
                  <b>{n}</b>
                  <i>{s === "done" ? "✓" : s === "today" ? "•" : ""}</i>
                </div>
              ))}
            </div>
          </div>
          <div className="m-tasks">
            <div className="m-taskcard" style={{ ["--c" as string]: "#f07b7b" }}>
              <div className="m-taskhead">
                <span className="m-letter sq">O</span>
                <div>
                  <b>OS</b>
                  <small>1 of 2 done</small>
                </div>
                <span className="m-plus">+</span>
              </div>
              <div className="m-task is-done">Process scheduling</div>
              <div className="m-task">Chapter 4 revision</div>
            </div>
            <div className="m-taskcard" style={{ ["--c" as string]: "#5b9bf5" }}>
              <div className="m-taskhead">
                <span className="m-letter sq">D</span>
                <div>
                  <b>dsa</b>
                  <small>No tasks</small>
                </div>
                <span className="m-plus">+</span>
              </div>
              <div className="m-plan">+ Plan something</div>
            </div>
          </div>
        </Showcase>

        {/* 3. GROUPS */}
        <Showcase
          icon={Users}
          eyebrow="Study groups"
          title={<>Find your people. <span>Stay accountable.</span></>}
          body="Discover public groups for JEE, NEET, UPSC, coding or college, or create your own and invite friends with a code."
          points={[
            "Daily study target for the whole group",
            "Join with an invite code",
            "Attendance and rankings inside every group",
          ]}
        >
          <div className="m-groups-head">
            <div>
              <b>Study groups</b>
              <small>Study together. Stay accountable.</small>
            </div>
            <div className="m-actions">
              <span className="m-ghost">Join with code</span>
              <span className="m-btn">+ Create group</span>
            </div>
          </div>
          <div className="m-chips">
            {["All", "General", "JEE", "NEET", "UPSC", "Coding", "College"].map((c, i) => (
              <span key={c} className={i === 0 ? "is-on" : ""}>
                {c}
              </span>
            ))}
          </div>
          <div className="m-group-grid">
            {[
              { l: "N", n: "night owls", tag: "General", desc: "padhai likhai karo re ✌️", goal: "8h/day", m: "6/10", p: 72, c: "#3fc2a8" },
              { l: "R", n: "RANK 1 SQUAD", tag: "JEE", desc: "Only for JEE aspirants. Daily 6h minimum.", goal: "6h/day", m: "12/30", p: 34, c: "#5b7cf5" },
            ].map((g) => (
              <div key={g.n} className="m-group" style={{ ["--c" as string]: g.c }}>
                <div className="m-group-top">
                  <span className="m-letter sq lg">{g.l}</span>
                  <div>
                    <b>{g.n}</b>
                    <small>
                      <em>{g.tag}</em> Public · 2d ago
                    </small>
                  </div>
                </div>
                <p>{g.desc}</p>
                <div className="m-group-meta">
                  <span>◎ {g.goal}</span>
                  <span>👥 {g.m}</span>
                </div>
                <div className="m-track">
                  <span style={{ width: `${g.p}%` }} />
                </div>
                <span className="m-open">Open room</span>
              </div>
            ))}
          </div>
        </Showcase>

        {/* 4. STUDY ROOM */}
        <Showcase
          flip
          icon={Radio}
          eyebrow="Study room"
          title={<>Lamps on. <span>Everyone&apos;s studying.</span></>}
          body="Inside a group, each member has a desk lamp. It lights up while they study and changes colour as their hours add up."
          points={[
            "See who's studying and who's away, live",
            "Lamp colour: green under 2h, yellow 2–4h, red 4h+",
            "Group time today and goal tracker",
          ]}
        >
          <div className="m-stat3">
            <div>
              <small>Studying now</small>
              <b className="m-green">3</b>
            </div>
            <div>
              <small>Group time today</small>
              <b>14:22:05</b>
            </div>
            <div>
              <small>8h goal reached</small>
              <b>1/4</b>
            </div>
          </div>
          <p className="m-label">Study room</p>
          <div className="m-lamps">
            {[
              { u: "@meera", t: "04:41:10", c: LAMP_COLORS.red, on: true, p: 58 },
              { u: "@aarav", t: "02:52:37", c: LAMP_COLORS.yellow, on: true, p: 36 },
              { u: "@riya", t: "01:05:48", c: LAMP_COLORS.green, on: true, p: 14 },
              { u: "@you", t: "02:31:20", c: LAMP_COLORS.off, on: false, p: 31 },
            ].map((m) => (
              <div key={m.u} className={`m-desk ${m.on ? "is-on" : ""} ${m.u === "@you" ? "is-you" : ""}`}>
                <MiniLamp color={m.c} active={m.on} />
                <b>{m.u === "@you" ? "@you · You" : m.u}</b>
                <code>{m.t}</code>
                <div className="m-track thin">
                  <span style={{ width: `${m.p}%`, background: "#ff7628" }} />
                </div>
                <em>{m.on ? "Studying" : "Away"}</em>
              </div>
            ))}
          </div>
        </Showcase>

        {/* 5. CHAT */}
        <Showcase
          icon={MessageSquare}
          eyebrow="Group chat"
          title={<>Talk, then get <span>back to work.</span></>}
          body="Every group has its own chat. Reply to a message, react, @mention a friend, and pin the important stuff."
          points={["Replies, reactions and @mentions", "Pinned announcements", "See who's online"]}
        >
          <div className="m-chat">
            <small className="m-chat-top">3 online · Messages are visible to group members</small>
            <div className="m-bub me">
              achha, mock kab hai?<i>04:10 PM</i>
            </div>
            <div className="m-bub me">
              mera exam hai toh ab main bhi ja rha hoon padhne<i>04:11 PM</i>
            </div>
            <span className="m-react">👍 2</span>
            <div className="m-them">
              <span className="m-letter round">M</span>
              <div className="m-bub them">
                <b className="m-orange">@meera</b>
                <div className="m-quote">
                  <b>@you</b>
                  koi dikkat hoga toh batana zarur
                </div>
                yoo okiii sab thik hai ✌️
                <i>09:37 PM</i>
              </div>
            </div>
            <div className="m-input">
              <span>☺</span>
              <p>Write a message… (@ to mention)</p>
              <span className="m-send">➤</span>
            </div>
          </div>
        </Showcase>

        {/* 6. WORLD */}
        <Showcase
          flip
          icon={Globe2}
          eyebrow="World"
          title={<>Study with <span>the whole world.</span></>}
          body="See how many students are studying right now, who's topping today's leaderboard, and exactly how far behind you are."
          points={["Live count of students studying now", "Today and yesterday leaderboards", "Your rank and the gap to the next spot"]}
        >
          <div className="m-world-top">
            <b>12 students are studying right now</b>
            <small>Start your timer and join them.</small>
          </div>
          <div className="m-podium">
            {[
              { r: 2, u: "@you", s: "CODING", t: "2:31:20" },
              { r: 1, u: "@meera", s: "LAW", t: "5:43:08" },
              { r: 3, u: "@aarav", s: "PHYSICS", t: "1:58:40" },
            ].map((p) => (
              <div key={p.r} className={`m-pod ${p.r === 1 ? "is-first" : ""}`}>
                <span className="m-rank">{p.r === 1 ? "♛" : p.r}</span>
                <span className="m-letter round lg">{p.u[1].toUpperCase()}</span>
                <b>{p.u}</b>
                <small>{p.s}</small>
                <strong>{p.t}</strong>
              </div>
            ))}
          </div>
          <div className="m-yourrank">
            Your rank today: <b>#2</b> of 48 · <small>3:11:48 behind @meera</small>
          </div>
        </Showcase>

        {/* MORE */}
        <div className="tp-more">
          {[
            { Icon: BarChart3, t: "Analysis", b: "Focus time, sessions, subjects and breaks over days and weeks. Add the browser extension for a focus score." },
            { Icon: Coffee, t: "Break check-ins", b: "When you stop, note why: food, phone, tired. Over time you'll spot what pulls you off track." },
            { Icon: MessageSquare, t: "Community", b: "Suggest ideas, reply to others and help decide what Tapasya builds next." },
          ].map(({ Icon, t, b }, i) => (
            <div key={t} className="tp-mini tp-reveal" style={{ ["--d" as string]: `${i * 90}ms` }}>
              <span className="tp-icon">
                <Icon size={16} />
              </span>
              <h4>{t}</h4>
              <p>{b}</p>
            </div>
          ))}
        </div>

        {/* FINAL CTA */}
        <div className="tp-cta tp-reveal">
          <h2>
            Your next hour starts <span>now.</span>
          </h2>
          <p>Free to join. One tap with Google and you&apos;re in.</p>
          <button
            type="button"
            onClick={onStart}
            disabled={loading}
            aria-busy={loading}
            className={`${outlineBtn} tp-cta-btn`}
          >
            <span className="absolute left-5">
              {loading ? (
                <Loader2 size={16} className="animate-spin text-[#ff7628]" />
              ) : (
                <GoogleIcon />
              )}
            </span>
            {loading ? "Opening Google…" : "Continue with Google"}
          </button>
        </div>

        <footer className="tp-foot">
          <span>
            Tapasya<b>.study</b>
          </span>
          <span>Made for students who show up.</span>
        </footer>
      </div>

      <style jsx global>{`
        .tp-features {
          position: relative;
          z-index: 5;
          background: #121212;
          border-top: 1px solid #262626;
          border-radius: 28px 28px 0 0;
          box-shadow: 0 -30px 80px rgba(0, 0, 0, 0.55);
          padding: 14px 0 28px;
        }
        .tp-handle { width: 44px; height: 4px; margin: 0 auto; border-radius: 99px; background: #2e2e2e; }
        .tp-wrap { max-width: 1180px; margin: 0 auto; padding: 72px clamp(18px, 5vw, 56px) 0; }
        .tp-head { max-width: 660px; margin: 0 auto 40px; text-align: center; }
        .tp-eyebrow { margin-bottom: 14px; font-size: 11px; font-weight: 600; letter-spacing: .28em; text-transform: uppercase; color: #ff7628; }
        .tp-head h2, .tp-cta h2 { font-size: clamp(30px, 4.4vw, 50px); font-weight: 600; line-height: 1.1; letter-spacing: -.045em; color: #f1eee9; }
        .tp-head h2 em { font-family: ui-serif, Georgia, serif; font-weight: 400; font-style: italic; letter-spacing: -.02em; color: #ff7628; }
        .tp-lede { margin: 18px auto 0; max-width: 520px; font-size: 15px; line-height: 1.75; color: #92908c; }

        /* showcase rows */
        .tp-show {
          display: grid;
          grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr);
          align-items: center;
          gap: clamp(28px, 5vw, 72px);
          padding: 56px 0;
        }
        .tp-show + .tp-show { border-top: 1px solid #1d1d1d; }
        .tp-show.is-flip .tp-copy { order: 2; }
        .tp-tag { display: inline-flex; align-items: center; gap: 7px; padding: 6px 11px; border-radius: 99px; background: rgba(255,118,40,.1); color: #ff8a45; font-size: 11px; font-weight: 600; letter-spacing: .14em; text-transform: uppercase; }
        .tp-copy h3 { margin-top: 18px; font-size: clamp(26px, 3vw, 36px); font-weight: 600; line-height: 1.12; letter-spacing: -.04em; color: #f1eee9; }
        .tp-copy h3 span { color: #ff7628; }
        .tp-body { margin-top: 14px; font-size: 15px; line-height: 1.75; color: #92908c; }
        .tp-points { margin-top: 20px; display: grid; gap: 10px; }
        .tp-points li { display: flex; gap: 10px; font-size: 13.5px; color: #cfcac2; }
        .tp-points li::before { content: "✓"; display: grid; place-items: center; width: 18px; height: 18px; flex: none; border-radius: 99px; background: rgba(255,118,40,.14); color: #ff7628; font-size: 10px; font-weight: 700; }

        .tp-screen {
          overflow: hidden;
          border: 1px solid #2a2a2a;
          border-radius: 18px;
          background: #0f0f0f;
          box-shadow: 0 30px 80px -30px rgba(0,0,0,.8), 0 0 0 6px rgba(255,255,255,.02);
          font-size: 12px;
          color: #e5e5e5;
        }
        .tp-screen-bar { display: flex; align-items: center; gap: 6px; padding: 10px 14px; border-bottom: 1px solid #1f1f1f; background: #161616; }
        .tp-screen-bar span { width: 9px; height: 9px; border-radius: 99px; background: #2e2e2e; }
        .tp-screen-bar em { margin: 0 auto; padding: 3px 14px; border-radius: 6px; background: #0f0f0f; font-style: normal; font-size: 10.5px; color: #8a8a8a; transform: translateX(-14px); }
        .tp-screen-body { display: grid; gap: 12px; padding: 16px; }

        /* shared mock bits */
        .tp-screen b { font-weight: 600; color: #f1eee9; }
        .tp-screen small { display: block; font-size: 10.5px; color: #8a8a8a; }
        .m-orange { color: #ff7628 !important; }
        .m-green { color: #4ade80 !important; }
        .m-letter { display: grid; place-items: center; width: 30px; height: 30px; flex: none; border-radius: 99px; background: color-mix(in srgb, var(--c, #ff7628) 85%, #fff 0%); color: #fff; font-weight: 700; font-size: 13px; box-shadow: 0 0 0 3px #141414, 0 0 0 5px color-mix(in srgb, var(--c, #ff7628) 35%, transparent); }
        .m-letter.sq { border-radius: 9px; box-shadow: none; background: color-mix(in srgb, var(--c, #ff7628) 18%, #161616); color: var(--c, #ff7628); }
        .m-letter.lg { width: 38px; height: 38px; font-size: 15px; }
        .m-letter.round { background: #4a2a1a; color: #ff9a5c; box-shadow: none; }
        .m-track { height: 5px; border-radius: 99px; background: #262626; overflow: hidden; }
        .m-track.thin { height: 3px; }
        .m-track span { display: block; height: 100%; border-radius: inherit; background: var(--c, #ff7628); transform: scaleX(0); transform-origin: left; transition: transform 1.2s cubic-bezier(.2,.8,.2,1) .35s; }
        .is-in .m-track span { transform: scaleX(1); }
        .m-btn { display: inline-block; padding: 6px 12px; border-radius: 99px; background: linear-gradient(180deg, #ff8a45, #f06a1d); color: #fff; font-weight: 600; font-size: 11px; box-shadow: 0 6px 18px -6px rgba(255,118,40,.7); }
        .m-ghost { display: inline-block; padding: 6px 12px; border: 1px solid #333; border-radius: 99px; color: #ddd; font-weight: 600; font-size: 11px; }
        .m-card { border: 1px solid #262626; border-radius: 14px; background: #151515; }

        /* timer */
        .m-hero { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 18px; padding: 16px; border: 1px solid #2a2a2a; border-radius: 16px; background: linear-gradient(135deg, #3a2316 0%, #161412 45%, #161412 70%, #2a1a12 100%); }
        .m-ring { position: relative; width: 150px; aspect-ratio: 1; }
        .m-ring svg { width: 100%; height: 100%; }
        .m-ring-fill { stroke-dasharray: 390; stroke-dashoffset: 390; transition: stroke-dashoffset 1.6s cubic-bezier(.2,.8,.2,1) .3s; }
        .is-in .m-ring-fill { stroke-dashoffset: 0; }
        .m-ring-text { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; gap: 2px; }
        .m-ring-text b { font-family: ui-monospace, Menlo, monospace; font-size: 24px; letter-spacing: -.02em; }
        .m-ring-text small { font-size: 8.5px; letter-spacing: .08em; color: #c9c2b8; }
        .m-pill { display: inline-block; padding: 4px 9px; border-radius: 99px; background: rgba(255,118,40,.16); color: #ff8a45; font-size: 9px; font-weight: 700; letter-spacing: .1em; }
        .m-big { margin-top: 6px; font-size: 38px; font-weight: 700; line-height: 1; letter-spacing: -.04em; color: #ff7628; }
        .m-big small { display: inline; font-size: 11px; font-weight: 500; letter-spacing: 0; color: #cfcac2; }
        .m-note { margin-top: 6px; font-size: 11px; color: #cfcac2; }
        .m-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 10px; }
        .m-stats div { padding: 8px 10px; border: 1px solid #2c2c2c; border-radius: 10px; background: rgba(0,0,0,.25); }
        .m-stats small { font-size: 8.5px; letter-spacing: .08em; }
        .m-stats b { font-size: 15px; }
        .m-subjects { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
        .m-subject { padding: 11px; border: 1px solid color-mix(in srgb, var(--c) 30%, #262626); border-radius: 14px; background: linear-gradient(160deg, color-mix(in srgb, var(--c) 10%, #141414), #141414 60%); }
        .m-subject-top { display: flex; align-items: center; gap: 9px; }
        .m-subject-top b { font-size: 11.5px; letter-spacing: .04em; }
        .m-subject-mid { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin: 10px 0 8px; }
        .m-subject-mid strong { font-family: ui-monospace, Menlo, monospace; font-size: 15px; font-weight: 700; color: #f1eee9; }
        .m-start { padding: 4px 8px; border-radius: 99px; background: var(--c); color: #fff; font-size: 9.5px; font-weight: 600; white-space: nowrap; box-shadow: 0 4px 14px -4px var(--c); }
        .m-subject-foot { display: flex; justify-content: space-between; margin-top: 6px; }
        .m-subject-foot small { font-size: 9px; }

        /* todo */
        .m-today { display: flex; align-items: center; justify-content: space-between; padding: 16px; border: 1px solid #2a2a2a; border-radius: 16px; background: linear-gradient(90deg, #161412 40%, #3a2316); }
        .m-today b { display: block; margin: 2px 0; font-size: 22px; letter-spacing: -.03em; }
        .m-today .m-btn { margin-top: 10px; }
        .m-mini-ring { position: relative; width: 70px; aspect-ratio: 1; }
        .m-mini-ring svg { width: 100%; }
        .m-mini-ring b { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; font-size: 14px; }
        .m-mini-fill { stroke-dasharray: 151; stroke-dashoffset: 151; transition: stroke-dashoffset 1.4s cubic-bezier(.2,.8,.2,1) .4s; }
        .is-in .m-mini-fill { stroke-dashoffset: 75.5; }
        .m-week { padding: 12px; border: 1px solid #262626; border-radius: 14px; background: #141414; }
        .m-week-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
        .m-week-head span { padding: 3px 9px; border-radius: 8px; background: #1f1f1f; color: #ccc; font-size: 10px; }
        .m-days { display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px; }
        .m-day { display: grid; justify-items: center; gap: 1px; padding: 7px 0 4px; border-radius: 10px; background: #1b1b1b; }
        .m-day small { font-size: 9px; }
        .m-day b { font-size: 14px; }
        .m-day i { height: 10px; font-style: normal; font-size: 9px; color: #4ade80; }
        .m-day.is-today { background: linear-gradient(180deg, #ff8a45, #f06a1d); box-shadow: 0 8px 20px -8px rgba(255,118,40,.8); }
        .m-day.is-today small, .m-day.is-today i { color: #fff; }
        .m-tasks { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .m-taskcard { display: grid; gap: 7px; align-content: start; padding: 11px; border: 1px solid #262626; border-radius: 14px; background: #141414; }
        .m-taskhead { display: flex; align-items: center; gap: 9px; padding-bottom: 8px; border-bottom: 2px solid #222; }
        .m-taskhead > div { flex: 1; }
        .m-plus { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 99px; background: color-mix(in srgb, var(--c) 20%, #1a1a1a); color: var(--c); font-weight: 700; }
        .m-task { display: flex; align-items: center; gap: 8px; padding: 8px 9px; border-radius: 9px; background: #1c1c1c; font-size: 11px; color: #ddd; }
        .m-task::before { content: ""; width: 12px; height: 12px; flex: none; border: 1.5px solid var(--c); border-radius: 99px; }
        .m-task.is-done { color: #6c6963; text-decoration: line-through; }
        .m-task.is-done::before { background: var(--c); }
        .m-plan { padding: 10px; border: 1px dashed #2e2e2e; border-radius: 9px; text-align: center; font-size: 10.5px; color: #8a8a8a; }

        /* groups */
        .m-groups-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 14px; border: 1px solid #2a2a2a; border-radius: 16px; background: linear-gradient(90deg, #161412 45%, #3a2316); }
        .m-groups-head b { font-size: 17px; letter-spacing: -.02em; }
        .m-actions { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
        .m-chips { display: flex; flex-wrap: wrap; gap: 5px; }
        .m-chips span { padding: 4px 10px; border: 1px solid #2c2c2c; border-radius: 99px; font-size: 10px; font-weight: 600; color: #bbb; }
        .m-chips span.is-on { border-color: #ff7628; background: rgba(255,118,40,.12); color: #ff8a45; }
        .m-group-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .m-group { display: grid; gap: 8px; padding: 12px; border: 1px solid #262626; border-top: 2px solid var(--c); border-radius: 14px; background: #141414; }
        .m-group-top { display: flex; gap: 9px; align-items: center; }
        .m-group-top b { font-size: 12.5px; }
        .m-group-top em { margin-right: 4px; padding: 1px 6px; border-radius: 99px; background: color-mix(in srgb, var(--c) 20%, transparent); color: var(--c); font-style: normal; font-weight: 600; }
        .m-group p { font-size: 10.5px; color: #aaa; min-height: 28px; }
        .m-group-meta { display: flex; gap: 12px; font-size: 10px; color: #bbb; }
        .m-open { padding: 7px; border: 1px solid #2c2c2c; border-radius: 99px; background: #1a1a1a; text-align: center; font-weight: 600; font-size: 10.5px; }

        /* study room */
        .m-stat3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
        .m-stat3 div { padding: 10px 12px; border: 1px solid #262626; border-radius: 12px; background: #141414; }
        .m-stat3 b { display: block; margin-top: 4px; font-size: 18px; letter-spacing: -.02em; }
        .m-label { font-weight: 600; font-size: 13px; color: #f1eee9; }
        .m-lamps { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
        .m-desk { display: grid; justify-items: center; gap: 4px; padding: 10px 8px; border: 1px solid #262626; border-radius: 14px; background: #141414; }
        .m-desk.is-on { border-color: rgba(74,222,128,.45); }
        .m-desk.is-you { border: 2px solid #ff7628; }
        .m-desk b { font-size: 10.5px; white-space: nowrap; }
        .m-desk code { font-family: ui-monospace, Menlo, monospace; font-size: 10.5px; color: #ddd; }
        .m-desk .m-track { width: 100%; }
        .m-desk em { margin-top: 2px; padding: 2px 8px; border-radius: 99px; background: #262626; font-style: normal; font-size: 9px; font-weight: 600; color: #aaa; }
        .m-desk.is-on em { background: rgba(74,222,128,.14); color: #4ade80; }
        .tp-lamp { position: relative; width: 48px; height: 48px; }
        .tp-lamp svg { position: relative; width: 100%; height: 100%; }
        .tp-lamp-glow { position: absolute; inset: 4px; border-radius: 99px; filter: blur(14px); opacity: .45; animation: tp-glow 3s ease-in-out infinite; }
        @keyframes tp-glow { 0%,100% { opacity: .35; } 50% { opacity: .6; } }

        /* chat */
        .m-chat { display: grid; gap: 7px; padding: 12px; border: 1px solid #262626; border-radius: 14px; background: #141414; }
        .m-chat-top { margin-bottom: 4px; }
        .m-bub { position: relative; max-width: 78%; padding: 8px 11px 16px; border-radius: 14px; font-size: 11.5px; line-height: 1.45; }
        .m-bub i { position: absolute; right: 10px; bottom: 3px; font-style: normal; font-size: 8.5px; opacity: .75; }
        .m-bub.me { justify-self: end; border-radius: 14px 14px 4px 14px; background: linear-gradient(180deg, #ff8a45, #f06a1d); color: #fff; }
        .m-react { justify-self: end; margin-top: -3px; padding: 2px 8px; border: 1px solid #333; border-radius: 99px; background: #1b1b1b; font-size: 10px; }
        .m-them { display: flex; align-items: flex-end; gap: 7px; }
        .m-bub.them { max-width: 82%; border-radius: 14px 14px 14px 4px; background: #1f1f1f; color: #e5e5e5; }
        .m-bub.them > b { display: block; font-size: 10px; }
        .m-quote { margin: 4px 0 6px; padding: 6px 8px; border-left: 3px solid #ff7628; border-radius: 6px; background: #2a2a2a; }
        .m-quote b { display: block; font-size: 9.5px; color: #ff8a45; }
        .m-input { display: flex; align-items: center; gap: 7px; margin-top: 6px; }
        .m-input > span:first-child { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 10px; background: #1d1d1d; color: #aaa; }
        .m-input p { flex: 1; padding: 8px 11px; border: 1px solid #2a2a2a; border-radius: 10px; background: #1a1a1a; font-size: 10.5px; color: #777; }
        .m-send { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 10px; background: #9a4a20; color: #fff; font-size: 11px; }

        /* world */
        .m-world-top { padding: 14px; border: 1px solid #2a2a2a; border-radius: 16px; background: linear-gradient(90deg, #161412 45%, #3a2316); }
        .m-world-top b { font-size: 16px; letter-spacing: -.02em; }
        .m-podium { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: end; gap: 8px; }
        .m-pod { display: grid; justify-items: center; gap: 3px; padding: 12px 6px; border: 1px solid #262626; border-radius: 14px; background: #141414; }
        .m-pod.is-first { padding: 18px 6px; border-color: #e0b53a; background: linear-gradient(180deg, #3a3016, #141414 70%); }
        .m-rank { display: grid; place-items: center; width: 20px; height: 20px; margin-bottom: 2px; border-radius: 99px; background: #d8d8d8; color: #111; font-size: 10px; font-weight: 700; }
        .m-pod:nth-child(3) .m-rank { background: #f0a060; }
        .m-pod.is-first .m-rank { background: #f5c842; color: #5a3d00; font-size: 12px; }
        .m-pod small { font-size: 9px; letter-spacing: .06em; }
        .m-pod strong { margin-top: 2px; font-size: 14px; font-weight: 700; color: #ff8a45; font-variant-numeric: tabular-nums; }
        .m-yourrank { padding: 10px 12px; border: 1px solid #ff7628; border-radius: 12px; font-size: 11.5px; color: #ddd; }
        .m-yourrank b { font-size: 14px; color: #ff7628; }
        .m-yourrank small { display: inline; }

        /* more */
        .tp-more { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; margin-top: 40px; }
        .tp-mini { padding: 22px; border: 1px solid #262626; border-radius: 18px; background: linear-gradient(180deg, #191919, #151515); }
        .tp-icon { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; background: rgba(255,118,40,.12); color: #ff7628; }
        .tp-mini h4 { margin-top: 14px; font-size: 17px; font-weight: 600; letter-spacing: -.02em; color: #f1eee9; }
        .tp-mini p { margin-top: 6px; font-size: 13px; line-height: 1.7; color: #8e8b86; }

        /* CTA + footer */
        .tp-cta { margin-top: 90px; display: flex; flex-direction: column; align-items: center; text-align: center; }
        .tp-cta h2 span { color: #ff7628; }
        .tp-cta p { margin-top: 14px; font-size: 14px; color: #92908c; }
        .tp-cta .tp-cta-btn { max-width: 340px; margin-top: 28px; background: #171717; }
        .tp-foot { display: flex; justify-content: space-between; gap: 12px; margin-top: 84px; padding-top: 22px; border-top: 1px solid #222; font-size: 12px; color: #5f5b55; }
        .tp-foot span:first-child { font-size: 15px; font-weight: 650; letter-spacing: -.03em; color: #e9e4dc; }
        .tp-foot b { color: #ff7628; font-weight: 650; }

        /* reveal */
        .tp-reveal { opacity: 0; transform: translateY(32px); transition: opacity .7s ease var(--d, 0ms), transform .9s cubic-bezier(.2,.8,.2,1) var(--d, 0ms); }
        .tp-screen.tp-reveal { transform: translateY(48px) scale(.97); }
        .tp-reveal.is-in, .tp-screen.tp-reveal.is-in { opacity: 1; transform: none; }

        @media (max-width: 900px) {
          .tp-show { grid-template-columns: minmax(0, 1fr); padding: 44px 0; gap: 26px; }
          .tp-show.is-flip .tp-copy { order: 0; }
          .tp-more { grid-template-columns: minmax(0, 1fr); }
        }
        @media (max-width: 560px) {
          .tp-features { border-radius: 22px 22px 0 0; }
          .tp-wrap { padding-top: 48px; }
          .tp-head { text-align: left; }
          .tp-lede { margin-left: 0; font-size: 14px; }
          .tp-body { font-size: 14px; }
          .tp-screen-body { padding: 10px; gap: 9px; }
          .m-hero { grid-template-columns: 1fr; justify-items: center; text-align: center; }
          .m-hero-side { width: 100%; }
          .m-subjects { grid-template-columns: minmax(0, 1fr); }
          .m-subject:nth-child(n+2) { display: none; }
          .m-tasks, .m-group-grid { grid-template-columns: minmax(0, 1fr); }
          .m-group:nth-child(2), .m-taskcard:nth-child(2) { display: none; }
          .m-groups-head { flex-direction: column; align-items: flex-start; }
          .m-lamps { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .m-stat3 b { font-size: 14px; }
          .m-day b { font-size: 12px; }
          .tp-cta { margin-top: 64px; }
          .tp-foot { margin-top: 60px; flex-direction: column; align-items: center; text-align: center; }
        }
        @media (prefers-reduced-motion: reduce) {
          .tp-reveal, .tp-screen.tp-reveal { transition: none !important; opacity: 1; transform: none; }
          .m-track span, .m-ring-fill, .m-mini-fill { transition: none !important; }
          .tp-lamp-glow { animation: none; }
        }
      `}</style>
    </section>
  );
}
/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
export default function AuthPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  // Render only after mount so server HTML and the first client render always
  // match (prevents hydration errors from stale HMR, extensions, etc.)
  const [mounted, setMounted] = useState(false);
  // True while we check whether the visitor is already signed in.
  const [checkingSession, setCheckingSession] = useState(true);

  const [screen, setScreen] = useState<Screen>("welcome");
  const [mode, setMode] = useState<AuthMode>("signin");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function clearMessages() {
    setError("");
    setMessage("");
  }

  function openMethods(nextMode: AuthMode) {
    setMode(nextMode);
    setScreen("methods");
    clearMessages();
  }

  function openEmail(nextMode: AuthMode) {
    setMode(nextMode);
    setScreen("email");
    clearMessages();
  }

  function goBack() {
    clearMessages();
    setShowPassword(false);
    if (screen === "email" && ENABLE_EMAIL_AUTH) {
      setScreen("welcome");
    } else if (screen === "email") {
      setScreen("methods");
    } else {
      setScreen("welcome");
    }
  }

  // Check whether the user's profile is complete, then route.
  const continueAfterLogin = useCallback(async () => {
    const { data: userData, error: userError } = await supabase.auth.getUser();

    if (userError || !userData.user) {
      setError("Unable to load your account. Please sign in again.");
      return false;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("username, exam, age")
      .eq("id", userData.user.id)
      .maybeSingle();

    if (profileError) {
      setError(friendlyError(profileError.message));
      return false;
    }

    const profileComplete =
      !!profile?.username && !!profile?.exam && !!profile?.age;

    router.replace(profileComplete ? "/" : "/auth/setup");
    router.refresh();
    return true;
  }, [router, supabase]);

  useEffect(() => {
    setMounted(true);

    // 1) Show errors passed back from /auth/callback (e.g. ?error_description=...)
    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const urlError =
      params.get("error_description") ||
      params.get("error") ||
      hash.get("error_description");
    if (urlError) {
      setError(friendlyError(decodeURIComponent(urlError.replace(/\+/g, " "))));
      window.history.replaceState(null, "", window.location.pathname);
    }

    // 2) If already signed in, skip the auth page entirely.
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (data.session) {
        const routed = await continueAfterLogin();
        if (!routed && !cancelled) setCheckingSession(false);
      } else {
        setCheckingSession(false);
      }
    })();

    // 3) Reset the spinner if the user comes back from Google via the
    //    browser's back button (page restored from bfcache).
    function onPageShow(e: PageTransitionEvent) {
      if (e.persisted) setLoading(false);
    }
    window.addEventListener("pageshow", onPageShow);

    return () => {
      cancelled = true;
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [supabase, continueAfterLogin]);

  // GOOGLE SIGN IN / SIGN UP (same flow for both)
  async function signInWithGoogle() {
    setLoading(true);
    clearMessages();

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          queryParams: { prompt: "select_account" },
        },
      });

      if (error) {
        setError(friendlyError(error.message));
        setLoading(false);
      }
      // On success the browser navigates away, so keep the spinner on.
    } catch {
      setError("Unable to connect. Please try again.");
      setLoading(false);
    }
  }

  // EMAIL SIGN IN / SIGN UP
  async function handleEmailAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    clearMessages();

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim();

    if (mode === "signup" && cleanName.length < 2) {
      setError("Please enter your name.");
      return;
    }

    setLoading(true);

    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: { display_name: cleanName },
          },
        });

        if (error) {
          setError(friendlyError(error.message));
        } else if (data.user && data.user.identities?.length === 0) {
          // Supabase returns a "fake" user (no error) when the email is taken.
          setError(friendlyError("already registered"));
        } else if (data.session) {
          await continueAfterLogin();
        } else {
          setPassword("");
          setMessage(
            `Account created! We sent a confirmation link to ${cleanEmail}. Open it to finish signing up.`
          );
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (error) {
          setError(friendlyError(error.message));
        } else {
          await continueAfterLogin();
        }
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  // Dark placeholder instead of `null`, so there's no white flash.
  if (!mounted || checkingSession) {
    return (
      <main className="flex min-h-[100svh] items-center justify-center bg-[#111111]">
        {mounted && (
          <Loader2
            size={18}
            className="animate-spin text-[#ff7628]"
            aria-label="Loading"
          />
        )}
      </main>
    );
  }

  return (
    <main className="relative min-h-screen overflow-x-clip bg-[#111111] text-[#e5e5e5]">
      {/* WELCOME / SPLIT INTRO SCREEN */}
      {screen === "welcome" && (
        <>
        <section className="welcome-shell relative min-h-[100svh] w-full overflow-hidden bg-[#111111]">
          <div className="welcome-left welcome-left-expanded">
            <div className="welcome-brand">
              tapasya<span>.</span>
            </div>
            <div className="welcome-art-wrap">
              <StudyScene />
              <p className="mt-1 px-4 text-center font-serif text-[15px] italic tracking-[0.01em] text-[#cbbfae]">
                Don&apos;t study alone — study together on Tapasya.
              </p>
            </div>
          </div>

          <div className="welcome-right welcome-right-visible">
            <div className="welcome-copy">
              <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.28em] text-[#ff7628]">
                Your space to grow
              </p>
              <h1 className="max-w-[520px] text-4xl font-semibold leading-[1.12] tracking-[-0.045em] text-[#f1eee9] sm:text-5xl lg:text-[58px]">
                Make every
                <span className="block text-[#ff7628]">hour count.</span>
              </h1>
              <p className="mt-6 max-w-[410px] text-[14px] leading-7 text-[#92908c] sm:text-[15px]">
                A space to focus deeply, find your people, and turn small study
                sessions into lasting progress.
              </p>

              <div className="mt-10 flex w-full max-w-[360px] flex-col gap-2.5">
                {/* GOOGLE — works for new and returning users */}
                <button
                  onClick={signInWithGoogle}
                  disabled={loading}
                  aria-busy={loading}
                  className={outlineBtn}
                >
                  <span className="absolute left-5">
                    {loading ? (
                      <Loader2 size={16} className="animate-spin text-[#ff7628]" />
                    ) : (
                      <GoogleIcon />
                    )}
                  </span>
                  {loading ? "Opening Google…" : "Continue with Google"}
                </button>

                {ENABLE_EMAIL_AUTH && (
                  <>
                    <button
                      onClick={() => openEmail("signup")}
                      disabled={loading}
                      className={outlineBtn}
                    >
                      <Mail size={15} className="absolute left-5 text-[#777777]" />
                      Sign up with email
                    </button>
                    <p className="mt-3 text-center text-[12px] text-[#888888]">
                      Already have an account?{" "}
                      <button
                        onClick={() => openEmail("signin")}
                        className="font-semibold text-[#ff7628] hover:text-[#ff985d]"
                      >
                        Sign in
                      </button>
                    </p>
                  </>
                )}

                {error && <ErrorNote>{error}</ErrorNote>}

                <p className="mt-3 text-center text-[11px] leading-5 text-[#5f5b55]">
                  New here or coming back — one tap gets you in.
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="scroll-hint"
            onClick={() =>
              document.getElementById("features")?.scrollIntoView({ behavior: "smooth" })
            }
          >
            See what&apos;s inside
            <ChevronDown size={16} />
          </button>

          <style jsx>{`
            .welcome-shell { display: flex; }
            .welcome-left {
              position: absolute; inset: 0 auto 0 0; z-index: 2;
              width: 100%; display: flex; flex-direction: column;
              align-items: center; justify-content: center;
              padding: 34px 28px 26px; background: #111111;
            }
            .welcome-left-expanded { width: 50%; padding: 34px 34px 26px; }
            .welcome-brand { position: absolute; top: 34px; left: 42px; color: #e9e4dc; font-size: 15px; font-weight: 650; letter-spacing: -.04em; }
            .welcome-brand span { color: #ff7628; }
            .welcome-art-wrap { width: min(560px, 100%); display: flex; flex-direction: column; align-items: center; transform: translateY(-3px) scale(.86); }
            .welcome-art-wrap :global(.scene) { width: min(560px, 94vw); }
            .welcome-left-expanded .welcome-art-wrap :global(.scene) { width: min(490px, 42vw); }
            .welcome-right { position: absolute; inset: 0 0 0 auto; width: 50%; display: flex; flex-direction: column; justify-content: center; padding: 80px clamp(30px, 7vw, 110px) 70px; animation: fade-in .5s ease-out both; }
            .welcome-copy { width: 100%; max-width: 540px; }
            @keyframes fade-in {
              from { opacity: 0; transform: translateY(8px); }
              to { opacity: 1; transform: none; }
            }
            @media (max-width: 760px) {
              .welcome-shell {
                min-height: 100svh;
                height: auto;
                display: flex;
                flex-direction: column;
                overflow: visible;
              }
              .welcome-left,
              .welcome-left-expanded {
                position: relative;
                inset: auto;
                z-index: 1;
                flex: 0 0 auto;
                width: 100%;
                min-height: 0;
                height: auto;
                padding: 58px 18px 0;
                justify-content: flex-start;
              }
              .welcome-brand { top: 20px; left: 22px; }
              .welcome-art-wrap {
                width: 100%;
                max-width: 360px;
                transform: none;
                margin: 0 auto;
              }
              .welcome-art-wrap :global(.scene),
              .welcome-left-expanded .welcome-art-wrap :global(.scene) {
                width: min(270px, 72vw);
                margin: 0 auto;
              }
              .welcome-art-wrap > p {
                margin-top: 0.25rem;
                padding-bottom: 4px;
                font-size: 13px;
                line-height: 1.5;
              }
              .welcome-right {
                position: relative;
                inset: auto;
                flex: 1 0 auto;
                width: 100%;
                min-height: 0;
                padding: 28px 24px max(34px, env(safe-area-inset-bottom));
                justify-content: flex-start;
              }
              .welcome-copy { max-width: 440px; margin: 0 auto; }
              .welcome-copy > p:first-child { margin-bottom: 12px; font-size: 10px; }
              .welcome-copy h1 { font-size: clamp(34px, 9vw, 40px); line-height: 1.08; }
              .welcome-copy > p:nth-of-type(2) { margin-top: 12px; line-height: 1.6; font-size: 13px; }
              .welcome-copy .mt-10 { margin-top: 22px; max-width: none; }
              .welcome-copy .mt-10 button { min-height: 50px; }
            }
            @media (max-width: 380px) {
              .welcome-left,
              .welcome-left-expanded { padding-left: 14px; padding-right: 14px; }
              .welcome-right { padding-left: 20px; padding-right: 20px; }
              .welcome-art-wrap :global(.scene),
              .welcome-left-expanded .welcome-art-wrap :global(.scene) { width: min(238px, 68vw); }
            }
            @media (min-width: 761px) and (max-height: 700px) {
              .welcome-left, .welcome-left-expanded { padding-top: 22px; padding-bottom: 18px; }
              .welcome-art-wrap { transform: scale(.72); }
              .welcome-art-wrap :global(.scene),
              .welcome-left-expanded .welcome-art-wrap :global(.scene) { width: min(390px, 36vw); }
              .welcome-right { padding-top: 48px; padding-bottom: 42px; }
              .welcome-copy .mt-10 { margin-top: 24px; }
            }
            /* Scroll cue */
            .scroll-hint {
              position: absolute; left: 50%; bottom: 22px; z-index: 3;
              transform: translateX(-50%);
              display: inline-flex; flex-direction: column; align-items: center; gap: 2px;
              padding: 6px 12px; border-radius: 99px;
              font-size: 10px; font-weight: 600; letter-spacing: .22em; text-transform: uppercase;
              color: #7d7a75; transition: color .2s ease;
            }
            .scroll-hint:hover { color: #ff7628; }
            .scroll-hint:focus-visible { outline: 2px solid #ff7628; outline-offset: 2px; }
            .scroll-hint :global(svg) { animation: hint-bob 1.8s ease-in-out infinite; color: #ff7628; }
            @keyframes hint-bob {
              0%, 100% { transform: translateY(0); opacity: .6; }
              50% { transform: translateY(5px); opacity: 1; }
            }

            /* Desktop: the welcome screen stays pinned and the features
               sheet slides up over it, while it eases back a little. */
            @media (min-width: 761px) {
              .welcome-shell {
                position: sticky; top: 0; height: 100svh;
                transform: scale(calc(1 - var(--intro-p, 0) * 0.06));
                transform-origin: 50% 0;
                filter: brightness(calc(1 - var(--intro-p, 0) * 0.55));
                border-radius: calc(var(--intro-p, 0) * 28px);
              }
            }
            @media (max-width: 760px) {
              .scroll-hint {
                position: relative; left: auto; bottom: auto; transform: none;
                align-self: center; margin: 0 auto max(18px, env(safe-area-inset-bottom));
              }
            }
            @media (prefers-reduced-motion: reduce) {
              .welcome-right { animation: none !important; }
              .scroll-hint :global(svg) { animation: none; }
            }
          `}</style>
        </section>
        <FeaturesSection onStart={signInWithGoogle} loading={loading} />
        </>
      )}

      {/* SIGN IN METHODS SCREEN */}
      {screen === "methods" && (
        <AuthShell
          onBack={goBack}
          eyebrow="Tapasya"
          title={mode === "signin" ? "Welcome back." : "Create your account."}
          subtitle="Choose how you'd like to continue."
        >
          <div className="flex flex-col gap-2.5">
            <button
              onClick={signInWithGoogle}
              disabled={loading}
              aria-busy={loading}
              className={outlineBtn}
            >
              <span className="absolute left-5">
                {loading ? (
                  <Loader2 size={16} className="animate-spin text-[#ff7628]" />
                ) : (
                  <GoogleIcon />
                )}
              </span>
              {mode === "signin" ? "Sign in with Google" : "Sign up with Google"}
            </button>

            <button
              onClick={() => openEmail(mode)}
              disabled={loading}
              className={outlineBtn}
            >
              <Mail size={15} className="absolute left-5 text-[#777777]" />
              {mode === "signin" ? "Sign in with email" : "Sign up with email"}
            </button>

            {error && <ErrorNote>{error}</ErrorNote>}

            <p className="mt-4 text-center text-[12px] text-[#888888]">
              {mode === "signin" ? "New to Tapasya?" : "Already have an account?"}{" "}
              <button
                onClick={() => openMethods(mode === "signin" ? "signup" : "signin")}
                className="font-semibold text-[#ff7628] hover:text-[#ff985d]"
              >
                {mode === "signin" ? "Create account" : "Sign in"}
              </button>
            </p>
          </div>
        </AuthShell>
      )}

      {/* EMAIL AUTH SCREEN */}
      {screen === "email" && (
        <AuthShell
          onBack={goBack}
          eyebrow={mode === "signin" ? "Sign in" : "Create account"}
          title={mode === "signin" ? "Welcome back." : "Let's get you started."}
          subtitle={
            mode === "signin"
              ? "Pick up right where you left off."
              : "Join a room full of people working toward the same goal."
          }
        >
          {message ? (
            <div>
              <SuccessNote>{message}</SuccessNote>
              <button
                onClick={() => {
                  setMode("signin");
                  clearMessages();
                }}
                className="mt-6 w-full text-center text-[12px] font-semibold text-[#ff7628] hover:text-[#ff985d]"
              >
                Back to sign in
              </button>
            </div>
          ) : (
            <>
              <form onSubmit={handleEmailAuth} className="space-y-4" noValidate={false}>
                {mode === "signup" && (
                  <div>
                    <label htmlFor="auth-name" className={labelClass}>
                      Your name
                    </label>
                    <input
                      id="auth-name"
                      required
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="What should we call you?"
                      maxLength={50}
                      className={inputClass}
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className={labelClass}>
                    Email
                  </label>
                  <input
                    id="auth-email"
                    required
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className={labelClass}>
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      required
                      type={showPassword ? "text" : "password"}
                      autoComplete={mode === "signin" ? "current-password" : "new-password"}
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === "signin" ? "Your password" : "Create a password"}
                      aria-describedby={mode === "signup" ? "auth-password-hint" : undefined}
                      className={`${inputClass} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[#777777] hover:text-white"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {mode === "signup" && (
                    <p id="auth-password-hint" className="mt-2 text-[11px] text-[#6f6a63]">
                      At least 6 characters.
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  aria-busy={loading}
                  className="!mt-6 flex h-[48px] w-full items-center justify-center gap-2 rounded-[7px] bg-[#ff7628] text-[14px] font-semibold text-white transition hover:bg-[#f5681b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff7628] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading && <Loader2 size={15} className="animate-spin" />}
                  {loading
                    ? mode === "signin"
                      ? "Signing in…"
                      : "Creating account…"
                    : mode === "signin"
                      ? "Sign in"
                      : "Create account"}
                </button>
              </form>

              {error && <ErrorNote>{error}</ErrorNote>}

              <div className="my-6 flex items-center gap-3 text-[11px] uppercase tracking-[0.2em] text-[#555]">
                <span className="h-px flex-1 bg-[#262626]" />
                or
                <span className="h-px flex-1 bg-[#262626]" />
              </div>

              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={loading}
                className={outlineBtn}
              >
                <span className="absolute left-5">
                  <GoogleIcon />
                </span>
                Continue with Google
              </button>

              <p className="mt-6 text-center text-[12px] text-[#888888]">
                {mode === "signin" ? "New to Tapasya?" : "Already have an account?"}{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode(mode === "signin" ? "signup" : "signin");
                    clearMessages();
                  }}
                  className="font-semibold text-[#ff7628] hover:text-[#ff985d]"
                >
                  {mode === "signin" ? "Create account" : "Sign in"}
                </button>
              </p>
            </>
          )}
        </AuthShell>
      )}
    </main>
  );
}