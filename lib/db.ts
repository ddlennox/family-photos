// Postgres-backed data layer. All pages and API routes import from here.
//
// Public API is unchanged from the JSON-file version it replaced — same nine
// functions, same shapes. That's deliberate: swapping storage should not
// ripple into the UI layer.

import type { QueryResultRow } from "pg";
import { Album, AlbumSection, Media } from "./types";
import { ensureReady, getPool } from "./pool";

// -----------------------------------------------------------------------------
// Row mappers — snake_case Postgres rows → camelCase TS shapes
// -----------------------------------------------------------------------------

interface AlbumRow {
  id: string;
  title: string;
  year: number;
  section: AlbumSection;
  cover_media_id: string | null;
  created_at: Date;
  updated_at: Date;
}

interface MediaRow {
  id: string;
  album_id: string;
  type: "image" | "video";
  storage_key: string;
  thumb_key: string | null;
  width: number;
  height: number;
  taken_at: Date;
  uploaded_at: Date;
  duration_sec: number | null;
}

function rowToAlbum(r: AlbumRow): Album {
  return {
    id: r.id,
    title: r.title,
    year: r.year,
    section: r.section,
    coverMediaId: r.cover_media_id,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  };
}

function rowToMedia(r: MediaRow): Media {
  const base: Media = {
    id: r.id,
    albumId: r.album_id,
    type: r.type,
    key: r.storage_key,
    width: r.width,
    height: r.height,
    takenAt: r.taken_at.toISOString(),
    uploadedAt: r.uploaded_at.toISOString(),
  };
  if (r.thumb_key) base.thumbKey = r.thumb_key;
  if (r.duration_sec != null) base.durationSec = r.duration_sec;
  return base;
}

async function query<Row extends QueryResultRow>(
  text: string,
  params: unknown[] = []
) {
  await ensureReady();
  const pool = getPool();
  return pool.query<Row>(text, params);
}

// -----------------------------------------------------------------------------
// Albums
// -----------------------------------------------------------------------------

export async function listAlbums(): Promise<Album[]> {
  const { rows } = await query<AlbumRow>(
    "SELECT * FROM albums ORDER BY year DESC, updated_at DESC"
  );
  return rows.map(rowToAlbum);
}

export async function listAlbumsByYear(year: number): Promise<Album[]> {
  // Order mirrors the old JSON-file version: holidays → events → general → random,
  // then by title. The CASE keeps us from exposing section ordering in SQL
  // scattered across the codebase.
  const { rows } = await query<AlbumRow>(
    `SELECT *
     FROM albums
     WHERE year = $1
     ORDER BY
       CASE section
         WHEN 'holidays' THEN 0
         WHEN 'events'   THEN 1
         WHEN 'general'  THEN 2
         WHEN 'random'   THEN 3
         ELSE 4
       END,
       title ASC`,
    [year]
  );
  return rows.map(rowToAlbum);
}

export async function listYears(): Promise<number[]> {
  const { rows } = await query<{ year: number }>(
    "SELECT DISTINCT year FROM albums ORDER BY year DESC"
  );
  return rows.map((r) => r.year);
}

export async function getAlbum(id: string): Promise<Album | null> {
  const { rows } = await query<AlbumRow>(
    "SELECT * FROM albums WHERE id = $1",
    [id]
  );
  return rows[0] ? rowToAlbum(rows[0]) : null;
}

export async function createAlbum(input: {
  title: string;
  year: number;
  section: AlbumSection;
}): Promise<Album> {
  const id = slugify(input.title) + "-" + randomShortId();
  const { rows } = await query<AlbumRow>(
    `INSERT INTO albums (id, title, year, section)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [id, input.title.trim(), input.year, input.section]
  );
  return rowToAlbum(rows[0]);
}

export async function deleteAlbum(id: string): Promise<void> {
  // ON DELETE CASCADE on media.album_id cleans up photos automatically.
  await query("DELETE FROM albums WHERE id = $1", [id]);
}

// -----------------------------------------------------------------------------
// Media
// -----------------------------------------------------------------------------

export async function listMediaByAlbum(albumId: string): Promise<Media[]> {
  const { rows } = await query<MediaRow>(
    "SELECT * FROM media WHERE album_id = $1 ORDER BY taken_at ASC",
    [albumId]
  );
  return rows.map(rowToMedia);
}

export async function listRandomFeed(limit = 60): Promise<Media[]> {
  // "Random" here = anything in a section='random' album, PLUS all videos.
  // Newest first, capped at `limit`.
  const { rows } = await query<MediaRow>(
    `SELECT m.*
     FROM media m
     JOIN albums a ON a.id = m.album_id
     WHERE a.section = 'random' OR m.type = 'video'
     ORDER BY m.taken_at DESC
     LIMIT $1`,
    [limit]
  );
  return rows.map(rowToMedia);
}

export async function listRecentAlbums(limit = 6): Promise<Album[]> {
  const { rows } = await query<AlbumRow>(
    "SELECT * FROM albums ORDER BY updated_at DESC LIMIT $1",
    [limit]
  );
  return rows.map(rowToAlbum);
}

/**
 * Insert a newly-uploaded photo or video. The upload handler calls this
 * after the blob is safely in R2. In the same transaction we bump the
 * parent album's `updated_at` so recent-activity sorts correctly and set
 * the cover if the album didn't have one yet.
 */
export async function createMedia(input: {
  albumId: string;
  type: "image" | "video";
  storageKey: string;
  thumbKey: string | null;
  width: number;
  height: number;
  takenAt: Date;
  durationSec: number | null;
}): Promise<Media> {
  const id = randomShortId() + randomShortId(); // ~12-char opaque id
  await ensureReady();
  const pool = getPool();
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const { rows } = await c.query<MediaRow>(
      `INSERT INTO media
         (id, album_id, type, storage_key, thumb_key, width, height, taken_at, duration_sec)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        id,
        input.albumId,
        input.type,
        input.storageKey,
        input.thumbKey,
        input.width,
        input.height,
        input.takenAt,
        input.durationSec,
      ]
    );
    await c.query(
      `UPDATE albums
         SET updated_at = NOW(),
             cover_media_id = COALESCE(cover_media_id, $2)
       WHERE id = $1`,
      [input.albumId, id]
    );
    await c.query("COMMIT");
    return rowToMedia(rows[0]);
  } catch (err) {
    await c.query("ROLLBACK");
    throw err;
  } finally {
    c.release();
  }
}

// -----------------------------------------------------------------------------
// helpers
// -----------------------------------------------------------------------------

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "")
      .slice(0, 40) || "album"
  );
}

function randomShortId(): string {
  return Math.random().toString(36).slice(2, 8);
}
