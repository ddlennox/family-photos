// Public-ish storage helpers. This module is deliberately client-safe:
// no fs, no AWS SDK, nothing that would pull Node built-ins into the
// browser bundle. Server-only writes live in `lib/storage.server.ts`.
//
// Phase-1 seed rows store full URLs (picsum.photos) directly in `key`;
// urlFor() passes those through unchanged so the demo data keeps working.

function publicUrlBase(): string {
  const v = process.env.NEXT_PUBLIC_R2_PUBLIC_URL ?? process.env.R2_PUBLIC_URL;
  return v ? v.replace(/\/+$/, "") : "";
}

/** Turn a storage key into a URL the browser can load. */
export function urlFor(key: string): string {
  if (!key) return "";
  if (key.startsWith("http://") || key.startsWith("https://")) return key;
  const base = publicUrlBase();
  // If env isn't set (e.g. previewing before R2 is configured) we return
  // a harmless path — the request will 404 rather than crash the page.
  return base ? `${base}/${key}` : `/__r2-not-configured__/${key}`;
}

// Legacy compat — existing imports do `import { storage } from "@/lib/storage"`.
export const storage = { urlFor };
