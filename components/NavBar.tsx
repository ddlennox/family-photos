"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/years", label: "Years" },
  { href: "/videos", label: "Videos" },
  { href: "/upload", label: "Upload" },
];

export default function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    await fetch("/api/logout", { method: "POST" });
    router.push("/login");
  }

  return (
    <>
      {/* Desktop + tablet: thin bar at top */}
      <header className="hidden md:flex items-center justify-between px-8 py-5 border-b border-ink-300/40 bg-paper/80 backdrop-blur sticky top-0 z-30">
        <Link
          href="/"
          className="font-serif text-xl tracking-tight text-ink-900"
        >
          Hayley
        </Link>
        <nav className="flex items-center gap-1">
          {NAV.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={
                  "px-4 py-2 rounded-full text-sm transition " +
                  (active
                    ? "bg-ink-900 text-paper"
                    : "text-ink-700 hover:bg-paper-soft")
                }
              >
                {item.label}
              </Link>
            );
          })}
          <button
            onClick={signOut}
            disabled={signingOut}
            className="ml-3 px-3 py-2 rounded-full text-xs text-ink-500 hover:text-ink-900 transition disabled:opacity-40"
          >
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </nav>
      </header>

      {/* Mobile: wordmark on top, tab bar on bottom */}
      <header className="md:hidden flex items-center justify-between px-5 pt-5 pb-3">
        <Link href="/" className="font-serif text-lg text-ink-900">
          Hayley
        </Link>
        <button
          onClick={signOut}
          disabled={signingOut}
          className="text-xs text-ink-500 disabled:opacity-40"
        >
          Sign out
        </button>
      </header>
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-paper/90 backdrop-blur border-t border-ink-300/40">
        <div className="grid grid-cols-4">
          {NAV.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={
                  "flex flex-col items-center justify-center py-3 text-xs transition " +
                  (active ? "text-ink-900 font-medium" : "text-ink-500")
                }
              >
                {item.label}
              </Link>
            );
          })}
        </div>
        {/* iOS home-indicator safe area */}
        <div className="h-[env(safe-area-inset-bottom)]" />
      </nav>
    </>
  );
}
