// POST /api/upload-abort  — cancel an in-progress multipart upload.
//
// If the client bails (user clicks cancel, network dies mid-upload, etc.)
// it calls this so R2 can free the already-uploaded parts immediately.
// If the client doesn't call it, R2's lifecycle policy (default 7d) will
// reclaim the orphaned parts — no data loss, just delayed cleanup.
//
// Input: { key, uploadId }

import { NextResponse } from "next/server";
import { readSessionCookieFromRequest, verifySession } from "@/lib/session";
import { abortMultipartUpload } from "@/lib/storage.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const ok = await verifySession(readSessionCookieFromRequest(req));
  if (!ok) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  let body: { key?: string; uploadId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { key, uploadId } = body;
  if (!key || !uploadId) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  try {
    await abortMultipartUpload(key, uploadId);
  } catch (err) {
    // Best-effort — a failed abort just delays R2-side GC. Don't 500 on it.
    console.error("AbortMultipartUpload failed", err);
  }
  return NextResponse.json({ ok: true });
}
