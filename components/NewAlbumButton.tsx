"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlbumSection } from "@/lib/types";

interface Props {
  defaultYear: number;
}

const SECTIONS: { value: AlbumSection; label: string }[] = [
  { value: "holidays", label: "Holidays" },
  { value: "events", label: "Events" },
  { value: "general", label: "General" },
];

export default function NewAlbumButton({ defaultYear }: Props) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [section, setSection] = useState<AlbumSection>("holidays");
  const [year, setYear] = useState<number>(defaultYear);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const res = await fetch("/api/albums", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, section, year }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setErr(data.error ?? "Something went wrong");
      return;
    }
    setTitle("");
    setOpen(false);
    start(() => router.refresh());
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed md:static bottom-20 right-5 md:bottom-auto md:right-auto z-20
                   inline-flex items-center gap-2 px-5 py-3 rounded-full
                   bg-ink-900 text-paper text-sm shadow-lift md:shadow-none
                   hover:opacity-90 transition"
      >
        <span className="text-lg leading-none -mt-0.5">+</span> New album
      </button>

      {open && (
        <div
          className="fixed inset-0 z-40 bg-ink-900/30 backdrop-blur-sm flex items-end md:items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={submit}
            className="w-full max-w-md bg-paper rounded-3xl p-6 md:p-8 shadow-lift"
          >
            <h3 className="font-serif text-2xl mb-5">New album</h3>

            <label className="block text-sm text-ink-500 mb-1">Title</label>
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Spain Trip"
              className="w-full px-4 py-3 rounded-xl bg-paper-soft border border-transparent focus:border-ink-300 outline-none mb-4"
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm text-ink-500 mb-1">Year</label>
                <input
                  type="number"
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="w-full px-4 py-3 rounded-xl bg-paper-soft outline-none tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm text-ink-500 mb-1">Section</label>
                <select
                  value={section}
                  onChange={(e) => setSection(e.target.value as AlbumSection)}
                  className="w-full px-4 py-3 rounded-xl bg-paper-soft outline-none"
                >
                  {SECTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {err && (
              <div className="mt-4 text-sm text-accent">{err}</div>
            )}

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-5 py-3 rounded-full text-ink-500 hover:text-ink-900"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={pending || title.trim().length === 0}
                className="px-5 py-3 rounded-full bg-ink-900 text-paper text-sm hover:opacity-90 disabled:opacity-40"
              >
                {pending ? "Creating…" : "Create album"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
