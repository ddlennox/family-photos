// Demo data so the starter isn't a ghost town on first run.
// Delete this file and the `seed*` imports in lib/db.ts once you have real data.

import { Album, Media } from "./types";

const iso = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).toISOString();

export const seedAlbums: Album[] = [
  {
    id: "spain-trip-2026",
    title: "Spain Trip",
    year: 2026,
    section: "holidays",
    coverMediaId: "spain-1",
    createdAt: iso(2026, 7, 8),
    updatedAt: iso(2026, 7, 20),
  },
  {
    id: "hayleys-birthday-2026",
    title: "Hayley's Birthday",
    year: 2026,
    section: "events",
    coverMediaId: "birthday-1",
    createdAt: iso(2026, 3, 14),
    updatedAt: iso(2026, 3, 14),
  },
  {
    id: "garden-spring-2026",
    title: "Garden in Spring",
    year: 2026,
    section: "general",
    coverMediaId: "garden-1",
    createdAt: iso(2026, 4, 3),
    updatedAt: iso(2026, 4, 3),
  },
  {
    id: "christmas-2025",
    title: "Christmas",
    year: 2025,
    section: "events",
    coverMediaId: "xmas-1",
    createdAt: iso(2025, 12, 25),
    updatedAt: iso(2025, 12, 25),
  },
  {
    id: "cornwall-2025",
    title: "Cornwall",
    year: 2025,
    section: "holidays",
    coverMediaId: "cornwall-1",
    createdAt: iso(2025, 8, 12),
    updatedAt: iso(2025, 8, 12),
  },
  {
    id: "random-2026",
    title: "Odds & Ends",
    year: 2026,
    section: "random",
    coverMediaId: "rand-1",
    createdAt: iso(2026, 1, 1),
    updatedAt: iso(2026, 4, 17),
  },
];

// Placeholder images via picsum.photos. Deterministic via `seed/<id>`.
// Swap for real media keys once phase 2 is in place.
const pic = (seed: string, w = 1200, h = 900) =>
  `https://picsum.photos/seed/${seed}/${w}/${h}`;

function imageSet(prefix: string, albumId: string, count: number, startDate: [number, number, number]): Media[] {
  return Array.from({ length: count }, (_, i) => {
    const [y, m, d] = startDate;
    return {
      id: `${prefix}-${i + 1}`,
      albumId,
      type: "image",
      key: pic(`${prefix}-${i + 1}`, 1600, 1200),
      thumbKey: pic(`${prefix}-${i + 1}`, 600, 450),
      width: 1600,
      height: 1200,
      takenAt: iso(y, m, Math.min(d + i, 28)),
      uploadedAt: iso(y, m, Math.min(d + i, 28)),
    } satisfies Media;
  });
}

export const seedMedia: Media[] = [
  ...imageSet("spain", "spain-trip-2026", 12, [2026, 7, 8]),
  ...imageSet("birthday", "hayleys-birthday-2026", 6, [2026, 3, 14]),
  ...imageSet("garden", "garden-spring-2026", 8, [2026, 4, 3]),
  ...imageSet("xmas", "christmas-2025", 10, [2025, 12, 24]),
  ...imageSet("cornwall", "cornwall-2025", 14, [2025, 8, 12]),
  ...imageSet("rand", "random-2026", 7, [2026, 1, 5]),
];
