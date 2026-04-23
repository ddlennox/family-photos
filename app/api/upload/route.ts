// POST /api/upload  — multipart/form-data
//
// fields:
//   albumId : the target album (string, required)
//   files   : one or more file fields named anything (we just take every file)
//
// Pipeline per file:
//   1. Stream to /tmp (so ffmpeg can probe it)
//   2. Upload the file bytes to R2
//   3. If it's a video: extract a thumbnail via ffmpeg, upload the thumb
//      too. If it's an image: skip the thumb — the browser will resize the
//      original for grid display.
//   4. Insert a media row referencing the storage keys.
//
// We stream through /tmp rather than going directly R2→ffmpeg→R2 because
// ffmpeg needs random-access on the input file (seeking to timestamp).
// Render gives every web service ~4GB of ephemeral /tmp, which is plenty
// for a family's video sizes.
//
// Response: { ok: true, media: [Media, ...] }

import { NextResponse } from "next/server";
import busboy from "busboy";
import { Readable } from "stream";
import { createWriteStream, createReadStream } from "fs";
import { mkdir, stat, unlink } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { createMedia, getAlbum } from "@/lib/db";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { putFile } from "@/lib/storage.server";
import { extractVideoThumbnail, probe } from "@/lib/thumbnail";

export const runtime = "nodejs";
export const maxDuration = 900; // 15 minutes — large videos on slow upstreams
export const dynamic = "force-dynamic";

interface ParsedFile {
  /** Local /tmp path after we've written the incoming bytes there. */
  localPath: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

// -----------------------------------------------------------------------------
// Multipart streaming → /tmp
// -----------------------------------------------------------------------------

async function parseMultipart(
  req: Request
): Promise<{ albumId: string; files: ParsedFile[] }> {
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    throw new HttpError(400, "Expected multipart/form-data");
  }
  if (!req.body) throw new HttpError(400, "Empty request body");

  // Fresh scratch dir per request so partial-failure cleanup is trivial.
  const scratch = path.join(
    tmpdir(),
    `hayley-upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  await mkdir(scratch, { recursive: true });

  const bb = busboy({
    headers: { "content-type": contentType },
    limits: {
      // 5GB per file. We write the full upload to /tmp (ffmpeg needs
      // random-access for thumbnail seeking) and Render's Starter plan
      // gives ~4GB ephemeral disk, so anything bigger risks a disk-full
      // error. For >5GB files we'd want direct-to-R2 multipart uploads
      // with presigned URLs — a rewrite of this whole flow.
      fileSize: 5 * 1024 * 1024 * 1024,
      files: 50,
    },
  });

  const files: ParsedFile[] = [];
  let albumId = "";
  const pendingWrites: Promise<ParsedFile>[] = [];

  bb.on("field", (name, value) => {
    if (name === "albumId") albumId = value;
  });

  bb.on("file", (_name, stream, info) => {
    const { filename, mimeType } = info;
    const localPath = path.join(
      scratch,
      `${Math.random().toString(36).slice(2, 10)}-${safeName(filename)}`
    );
    const out = createWriteStream(localPath);
    let truncated = false;
    stream.on("limit", () => {
      truncated = true;
    });
    pendingWrites.push(
      new Promise<ParsedFile>((resolve, reject) => {
        stream.pipe(out);
        out.on("finish", async () => {
          if (truncated) {
            reject(new HttpError(413, `${filename} exceeds the 2GB limit`));
            return;
          }
          try {
            const s = await stat(localPath);
            resolve({
              localPath,
              filename,
              mimeType,
              sizeBytes: s.size,
            });
          } catch (err) {
            reject(err);
          }
        });
        out.on("error", reject);
        stream.on("error", reject);
      })
    );
  });

  const done = new Promise<void>((resolve, reject) => {
    bb.on("close", () => resolve());
    bb.on("error", reject);
  });

  // Pipe the Web ReadableStream body into busboy.
  const nodeStream = Readable.fromWeb(
    req.body as unknown as Parameters<typeof Readable.fromWeb>[0]
  );
  nodeStream.pipe(bb);
  nodeStream.on("error", (err) => bb.destroy(err));

  await done;
  for (const p of pendingWrites) files.push(await p);

  if (!albumId) throw new HttpError(400, "Missing albumId field");
  if (files.length === 0) throw new HttpError(400, "No files in upload");

  return { albumId, files };
}

function safeName(s: string): string {
  return s.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80) || "file";
}

// -----------------------------------------------------------------------------
// Per-file pipeline: probe → upload → thumbnail (for video) → DB row
// -----------------------------------------------------------------------------

async function ingest(
  albumId: string,
  f: ParsedFile
): Promise<Awaited<ReturnType<typeof createMedia>>> {
  const isVideo = f.mimeType.startsWith("video/") || /\.mp4|\.mov|\.m4v|\.webm$/i.test(f.filename);
  const ext = (path.extname(f.filename) || (isVideo ? ".mp4" : ".jpg")).toLowerCase();
  const mediaKey = `${isVideo ? "videos" : "photos"}/${albumId}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}${ext}`;

  // For photos we probe dimensions from ffprobe (works on JPEG/PNG/HEIC).
  // If probe fails (rare), fall back to 0×0 — it's only used for aspect
  // ratio hinting, not correctness.
  let width = 0;
  let height = 0;
  let durationSec: number | null = null;
  try {
    const info = await probe(f.localPath);
    width = info.width;
    height = info.height;
    if (isVideo) durationSec = info.durationSec;
  } catch {
    // ignore — leave 0×0
  }

  // Upload the main file.
  await putFile(mediaKey, f.localPath, f.mimeType || fallbackMime(ext));

  // Video thumb.
  let thumbKey: string | null = null;
  if (isVideo) {
    try {
      const thumb = await extractVideoThumbnail(f.localPath);
      thumbKey = `thumbs/${albumId}/${path.basename(thumb.path)}`;
      await putFile(thumbKey, thumb.path, "image/jpeg");
      // Use thumbnail dims for display since videos often have weird
      // container-vs-display aspect ratios.
      width = thumb.width;
      height = thumb.height;
      await unlink(thumb.path).catch(() => {});
    } catch (err) {
      // Thumbnail failure shouldn't lose the upload — the grid falls back
      // to the original file (videos inline-play on mobile Safari fine).
      console.error("thumbnail failed for", f.filename, err);
    }
  }

  await unlink(f.localPath).catch(() => {});

  return createMedia({
    albumId,
    type: isVideo ? "video" : "image",
    storageKey: mediaKey,
    thumbKey,
    width,
    height,
    takenAt: new Date(),
    durationSec,
  });
}

function fallbackMime(ext: string): string {
  switch (ext) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".heic":
      return "image/heic";
    case ".webp":
      return "image/webp";
    case ".gif":
      return "image/gif";
    case ".mp4":
    case ".m4v":
      return "video/mp4";
    case ".mov":
      return "video/quicktime";
    case ".webm":
      return "video/webm";
    default:
      return "application/octet-stream";
  }
}

// -----------------------------------------------------------------------------
// Route
// -----------------------------------------------------------------------------

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Read the hayley_session cookie from a bare Request without relying on
// NextRequest (keeps this route runnable as plain Web Request).
function readSessionCookie(req: Request): string | undefined {
  const header = req.headers.get("cookie") ?? "";
  for (const chunk of header.split(";")) {
    const [name, ...rest] = chunk.trim().split("=");
    if (name === SESSION_COOKIE) return rest.join("=");
  }
  return undefined;
}

export async function POST(req: Request) {
  // Middleware skips /api/upload to avoid the 10MB body buffer, so we
  // verify the session cookie ourselves before accepting any bytes.
  const ok = await verifySession(readSessionCookie(req));
  if (!ok) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  let parsed;
  try {
    parsed = await parseMultipart(req);
  } catch (err) {
    if (err instanceof HttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("upload parse failed", err);
    return NextResponse.json({ error: "Upload parse failed" }, { status: 400 });
  }

  // Make sure the album actually exists before we start streaming to R2.
  const album = await getAlbum(parsed.albumId);
  if (!album) {
    return NextResponse.json({ error: "Album not found" }, { status: 404 });
  }

  const out: Awaited<ReturnType<typeof createMedia>>[] = [];
  for (const f of parsed.files) {
    try {
      const media = await ingest(parsed.albumId, f);
      out.push(media);
    } catch (err) {
      console.error("ingest failed for", f.filename, err);
      // Keep going for the other files — partial success is better than
      // losing everything because one HEIC was malformed.
      await unlink(f.localPath).catch(() => {});
    }
  }

  if (out.length === 0) {
    return NextResponse.json(
      { error: "All files failed to upload" },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, media: out });
}
