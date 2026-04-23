// POST /api/upload-init  — begin a direct-to-R2 multipart upload.
//
// Input JSON:
//   { albumId, filename, contentType, size, hasThumbnail }
//
// Output JSON:
//   {
//     key,            // final R2 object key
//     uploadId,       // R2 multipart upload handle
//     totalParts,     // ceil(size / MULTIPART_PART_SIZE)
//     partSize,       // so the client slices the file the same way
//     partUrls,       // presigned PUT URL for each part, in order 1..N
//     thumbKey,       // optional — where to PUT the client-generated thumb
//     thumbPutUrl,    // optional — presigned PUT for that thumb
//   }
//
// All URLs are valid for 6 hours (parts) / 30 min (thumb). The client
// then PUTs each part directly to R2, collects the ETag header from each
// response, and calls /api/upload-complete to finalize.

import { NextResponse } from "next/server";
import path from "path";
import { getAlbum } from "@/lib/db";
import { readSessionCookieFromRequest, verifySession } from "@/lib/session";
import {
  MULTIPART_MAX_PARTS,
  MULTIPART_PART_SIZE,
  createMultipartUpload,
  presignPut,
  presignUploadPart,
} from "@/lib/storage.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface InitBody {
  albumId: string;
  filename: string;
  contentType: string;
  size: number;
  hasThumbnail?: boolean;
}

function safeExt(filename: string, contentType: string): string {
  const fromName = path.extname(filename).toLowerCase();
  if (fromName && /^\.[a-z0-9]{1,6}$/.test(fromName)) return fromName;
  if (contentType.startsWith("video/")) return ".mp4";
  if (contentType === "image/heic" || contentType === "image/heif") return ".heic";
  if (contentType.startsWith("image/")) return ".jpg";
  return ".bin";
}

function rand(): string {
  return Math.random().toString(36).slice(2, 10);
}

export async function POST(req: Request) {
  const ok = await verifySession(readSessionCookieFromRequest(req));
  if (!ok) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  let body: InitBody;
  try {
    body = (await req.json()) as InitBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { albumId, filename, contentType, size } = body;
  if (
    !albumId ||
    !filename ||
    !contentType ||
    typeof size !== "number" ||
    !Number.isFinite(size) ||
    size <= 0
  ) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  const album = await getAlbum(albumId);
  if (!album) {
    return NextResponse.json({ error: "Album not found" }, { status: 404 });
  }

  const totalParts = Math.max(1, Math.ceil(size / MULTIPART_PART_SIZE));
  if (totalParts > MULTIPART_MAX_PARTS) {
    return NextResponse.json(
      { error: "File exceeds maximum upload size" },
      { status: 413 }
    );
  }

  const isVideo = contentType.startsWith("video/");
  const ext = safeExt(filename, contentType);
  const key = `${isVideo ? "videos" : "photos"}/${albumId}/${Date.now()}-${rand()}${ext}`;

  let uploadId: string;
  try {
    uploadId = await createMultipartUpload(key, contentType);
  } catch (err) {
    console.error("CreateMultipartUpload failed", err);
    return NextResponse.json({ error: "Could not start upload" }, { status: 500 });
  }

  // Presign every part upfront. Each call is pure crypto (~1ms), so even
  // 320 parts for a 5GB file comes back in under half a second. Doing it
  // upfront means the client has no round-trip latency mid-upload.
  const partUrls = await Promise.all(
    Array.from({ length: totalParts }, (_, i) =>
      presignUploadPart(key, uploadId, i + 1)
    )
  );

  let thumbKey: string | null = null;
  let thumbPutUrl: string | null = null;
  if (body.hasThumbnail) {
    thumbKey = `thumbs/${albumId}/${Date.now()}-${rand()}.jpg`;
    thumbPutUrl = await presignPut(thumbKey, "image/jpeg");
  }

  return NextResponse.json({
    key,
    uploadId,
    totalParts,
    partSize: MULTIPART_PART_SIZE,
    partUrls,
    thumbKey,
    thumbPutUrl,
  });
}
