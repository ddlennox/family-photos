// Postgres pool + one-shot schema + seed.
//
// Design notes:
// - Single module-level Pool. Kept small (max: 3) because Render's Basic-256mb
//   tier has a modest connection limit and Next.js spins up multiple workers.
// - `ensureReady()` runs CREATE TABLE IF NOT EXISTS and the demo seed on the
//   first call. All subsequent calls await the same promise — no race, no
//   duplicate inserts.
// - Seed runs only when `albums` is empty, so:
//     • first boot of a fresh DB → demo albums appear (good for demos/dev)
//     • later boots → real family data is left completely alone
// - SSL is on for Render's managed Postgres (it serves a self-signed cert).

import { Pool } from "pg";
import { seedAlbums, seedMedia } from "./seed";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS albums (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  year           INTEGER NOT NULL,
  section        TEXT NOT NULL CHECK (section IN ('holidays','events','general','random')),
  cover_media_id TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS albums_year_idx ON albums(year);
CREATE INDEX IF NOT EXISTS albums_updated_at_idx ON albums(updated_at DESC);

CREATE TABLE IF NOT EXISTS media (
  id           TEXT PRIMARY KEY,
  album_id     TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  type         TEXT NOT NULL CHECK (type IN ('image','video')),
  storage_key  TEXT NOT NULL,
  thumb_key    TEXT,
  width        INTEGER NOT NULL,
  height       INTEGER NOT NULL,
  taken_at     TIMESTAMPTZ NOT NULL,
  uploaded_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  duration_sec INTEGER
);

CREATE INDEX IF NOT EXISTS media_album_idx ON media(album_id);
CREATE INDEX IF NOT EXISTS media_taken_at_idx ON media(taken_at DESC);
`;

let _pool: Pool | null = null;
let _ready: Promise<void> | null = null;

export function getPool(): Pool {
  if (_pool) return _pool;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. In dev: copy .env.example to .env.local and " +
        "paste the External Database URL from the Render dashboard."
    );
  }

  const onRender = /render\.com/i.test(connectionString);
  _pool = new Pool({
    connectionString,
    max: 3,
    idleTimeoutMillis: 30_000,
    // Render's managed Postgres serves a self-signed cert; tell node not to
    // reject it. Local dev DBs typically don't use SSL.
    ssl: onRender ? { rejectUnauthorized: false } : undefined,
  });

  return _pool;
}

/** Idempotent. Safe to call on every request — only the first call does work. */
export function ensureReady(): Promise<void> {
  if (!_ready) _ready = initialize();
  return _ready;
}

async function initialize(): Promise<void> {
  const pool = getPool();
  await pool.query(SCHEMA_SQL);

  const { rows } = await pool.query<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM albums"
  );
  if (rows[0].count === "0") {
    await insertSeed(pool);
  }
}

async function insertSeed(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const a of seedAlbums) {
      await client.query(
        `INSERT INTO albums (id, title, year, section, cover_media_id, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO NOTHING`,
        [
          a.id,
          a.title,
          a.year,
          a.section,
          a.coverMediaId,
          a.createdAt,
          a.updatedAt,
        ]
      );
    }
    for (const m of seedMedia) {
      await client.query(
        `INSERT INTO media (id, album_id, type, storage_key, thumb_key, width, height, taken_at, uploaded_at, duration_sec)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (id) DO NOTHING`,
        [
          m.id,
          m.albumId,
          m.type,
          m.key,
          m.thumbKey ?? null,
          m.width,
          m.height,
          m.takenAt,
          m.uploadedAt,
          m.durationSec ?? null,
        ]
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
