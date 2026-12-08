import Link from "next/link";
import type { ReactNode } from "react";

// Change this to the email you want people to write to
export const CONTACT_EMAIL = "YOUR_EMAIL@example.com";

export const INFO_LINKS = [
  { href: "/about", label: "About" },
  { href: "/privacy", label: "Privacy" },
  { href: "/contact", label: "Contact" },
];

export default function InfoPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main style={{ minHeight: "100svh", background: "#111", color: "#cfcac2" }} className="px-6 py-8">
      <article className="mx-auto max-w-[640px] text-[15px] leading-7 [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-[18px] [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:mt-3">
        <Link href="/auth" style={{ color: "#ff7628" }}>Back to Tapasya</Link>
        <h1 className="mt-8 text-[32px] font-semibold" style={{ color: "#f1eee9" }}>{title}</h1>
        {children}
        <nav className="mt-12 flex gap-5 border-t border-[#262626] pt-5 text-[13px]">
          {INFO_LINKS.map(l => <Link key={l.href} href={l.href}>{l.label}</Link>)}
        </nav>
      </article>
    </main>
  );
}
