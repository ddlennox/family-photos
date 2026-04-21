// A very small JSON-file "database". Phase 1 swaps this out for Postgres.
//
// Design note: keeping the API small and promise-based means the swap is a
// drop-in — only this file changes, not any of the pages or API routes.

import fs from "node:fs/promises";
import path from "node:path";
import { Album, AlbumSection, Media, SECTION_ORDER } from "./types";
import { seedAlbums, seedMedia } from "./seed";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "db.json");

interface Snapshot {
  albums: Album[];
  media: Media[];
}

async function readSnapshot(): Promise<Snapshot> {
  try {
    const raw = await fs.readFile(DB_PATH, "utf8");
    return JSON.parse(raw) as Snapshot;
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      // First run — seed with demo data so the UI has something to show.
      const seed: Snapshot = { albums: seedAlbums, media: seedMedia };
      await fs.mkdir(DATA_DIR, { recursive: true });
      await fs.writeFile(DB_PATH, JSON.stringify(seed, null, 2), "utf8");
      return seed;
    }
    throw err;
  }
}

async function writeSnapshot(snap: Snapshot): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_PATH, JSON.stringify(snap, null, 2), "utf8");
}

// -----------------------------------------------------------------------------
// Albums
// -----------------------------------------------------------------------------

export async function listAlbums(): Promise<Album[]> {
  const { albums } = await readSnapshot();
  return albums;
}

export async function listAlbumsByYear(year: number): Promise<Album[]> {
  const all = await listAlbums();
  return all
    .filter((a) => a.year === year)
    .sort((a, b) => {
      const sa = SECTION_ORDER.indexOf(a.section);
      const sb = SECTION_ORDER.indexOf(b.section);
      if (sa !== sb) return sa - sb;
      return a.title.localeCompare(b.title);
    });
}

export async function listYears(): Promise<number[]> {
  const albums = await listAlbums();
  const years = Array.from(new Set(albums.map((a) => a.year)));
  return years.sort((a, b) => b - a);
}

export async function getAlbum(id: string): Promise<Album | null> {
  const { albums } = await readSnapshot();
  return albums.find((a) => a.id === id) ?? null;
}

export async function createAlbum(input: {
  title: string;
  year: number;
  section: AlbumSection;
}): Promise<Album> {
  const snap = await readSnapshot();
  const now = new Date().toISOString();
  const album: Album = {
    id: slugify(input.title) + "-" + randomShortId(),
    title: input.title.trim(),
    year: input.year,
    section: input.section,
    coverMediaId: null,
    createdAt: now,
    updatedAt: now,
  };
  snap.albums.push(album);
  await writeSnapshot(snap);
  return album;
}

export async function deleteAlbum(id: string): Promise<void> {
  const snap = await readSnapshot();
  snap.albums = snap.albums.filter((a) => a.id !== id);
  snap.media = snap.media.filter((m) => m.albumId !== id);
  await writeSnapshot(snap);
}

// -----------------------------------------------------------------------------
// Media
// -----------------------------------------------------------------------------

export async function listMediaByAlbum(albumId: string): Promise<Media[]> {
  const { media } = await readSnapshot();
  return media
    .filter((m) => m.albumId === albumId)
    .sort((a, b) => a.takenAt.localeCompare(b.takenAt));
}

export async function listRandomFeed(limit = 60): Promise<Media[]> {
  const { media, albums } = await readSnapshot();
  const randomAlbumIds = new Set(
    albums.filter((a) => a.section === "random").map((a) => a.id)
  );
  const feed = media
    .filter((m) => randomAlbumIds.has(m.albumId) || m.type === "video")
    .sort((a, b) => b.takenAt.localeCompare(a.takenAt))
    .slice(0, limit);
  return feed;
}

export async function listRecentAlbums(limit = 6): Promise<Album[]> {
  const { albums } = await readSnapshot();
  return albums
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, limit);
}

// -----------------------------------------------------------------------------
// helpers
// -----------------------------------------------------------------------------

function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "")
    .slice(0, 40) || "album";
}

function randomShortId(): string {
  return Math.random().toString(36).slice(2, 8);
}
