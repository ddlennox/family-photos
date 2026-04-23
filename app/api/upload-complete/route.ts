// POST /api/upload-complete  — finalize a direct-to-R2 upload.
//
// Input JSON:
//   {
//     albumId,
//     key, uploadId,            // from /api/upload-init
//     parts: [{ PartNumber, ETag }, ...],
//     filename, contentType,    // for record keeping
//     width, height,            // client-probed dimensions (0 if unknown)
//     durationSec?,             // videos only
//     thumbKey?,                // client uploaded a thumb to this key
//     takenAt?,                 // ISO string — from file.lastModified, if set
//   }
//
// Steps:
//   1. CompleteMultipartUpload on R2 (assembles the object).
//   2. Insert the media row, bumping the album cover + updated_at.
//   3. Return the new media record.

import { NextResponse } from "next/server";
import { createMedia, getAlbum } from "@/lib/db";
import { readSessionCookieFromRequest, verifySession } from "@/lib/session";
import {
  abortMultipartUpload,
  completeMultipartUpload,
} from "@/lib/storage.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Part {
  PartNumber: number;
  ETag: string;
}

interface CompleteBody {
  albumId: string;
  key: string;
  uploadId: string;
  parts: Part[];
  filename: string;
  contentType: string;
  width?: number;
  height?: number;
  durationSec?: number;
  thumbKey?: string | null;
  takenAt?: string | null;
}

export async function POST(req: Request) {
  const ok = await verifySession(readSessionCookieFromRequest(req));
  if (!ok) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  let body: CompleteBody;
  try {
    body = (await req.json()) as CompleteBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const {
    albumId,
    key,
    uploadId,
    parts,
    filename,
    contentType,
    width = 0,
    height = 0,
    durationSec,
    thumbKey = null,
    takenAt,
  } = body;

  if (!albumId || !key || !uploadId || !Array.isArray(parts) || parts.length === 0) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  const album = await getAlbum(albumId);
  if (!album) {
    return NextResponse.json({ error: "Album not found" }, { status: 404 });
  }

  // Validate parts have ETags — otherwise R2 will reject CompleteMultipart
  // anyway, but the error is clearer from here.
  for (const p of parts) {
    if (!p.ETag || typeof p.PartNumber !== "number") {
      return NextResponse.json(
        { error: "Malformed parts array" },
        { status: 400 }
      );
    }
  }

  try {
    await completeMultipartUpload(key, uploadId, parts);
  } catch (err) {
    console.error("CompleteMultipartUpload failed", err);
    // Try to clean up — if this also fails, R2's lifecycle eventually does.
    abortMultipartUpload(key, uploadId).catch(() => {});
    return NextResponse.json(
      { error: "Could not finalize upload" },
      { status: 500 }
    );
  }

  const isVideo = contentType.startsWith("video/");
  const media = await createMedia({
    albumId,
    type: isVideo ? "video" : "image",
    storageKey: key,
    thumbKey: thumbKey || null,
    width,
    height,
    takenAt: takenAt ? new Date(takenAt) : new Date(),
    durationSec: typeof durationSec === "number" ? durationSec : null,
  });

  // filename is accepted but currently unused — we keep it in the API shape
  // for future "original filename" display and logging.
  void filename;

  return NextResponse.json({ ok: true, media });
}
