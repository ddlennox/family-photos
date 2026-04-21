"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export default function LoginForm() {
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? "/";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    setLoading(false);
    if (!res.ok) {
      setErr("That's not quite right.");
      setPassword("");
      return;
    }
    router.push(next);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="w-full max-w-sm text-center">
      <h1 className="font-serif text-4xl text-ink-900">Welcome home.</h1>
      <p className="text-ink-500 mt-3 mb-10">Family memories, in one place.</p>

      <input
        type="password"
        autoFocus
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Password"
        className={
          "w-full px-5 py-4 rounded-2xl bg-paper-soft text-center tracking-wide " +
          "border border-transparent focus:border-ink-300 outline-none transition " +
          (err ? "animate-[shake_0.4s_ease]" : "")
        }
      />
      {err && <div className="mt-3 text-sm text-accent">{err}</div>}

      <button
        type="submit"
        disabled={loading || password.length === 0}
        className="mt-5 w-full px-5 py-4 rounded-2xl bg-ink-900 text-paper hover:opacity-90 transition disabled:opacity-40"
      >
        {loading ? "Signing you in…" : "Continue"}
      </button>

      <style jsx global>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          40% { transform: translateX(6px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(4px); }
        }
      `}</style>
    </form>
  );
}
