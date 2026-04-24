// Delete a single photo or video. Auth is enforced by middleware (the
// matcher includes /api/media/*). The DB row is the source of truth, so we
// delete it first and only then try to clean up the R2 objects — a stuck DB
// row would actively confuse the UI, whereas an orphaned R2 object is just
// wasted bytes that we can sweep up later.

import { NextResponse } from "next/server";
import { deleteMedia } from "@/lib/db";
import { deleteObject } from "@/lib/storage.server";

export const runtime = "nodejs";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const removed = await deleteMedia(id);
  if (!removed) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Best-effort R2 cleanup. We don't await failures into the response —
  // the DB row is already gone so the client's optimistic update is safe.
  try {
    await deleteObject(removed.storageKey);
  } catch (err) {
    console.error("[media DELETE] R2 cleanup failed for", removed.storageKey, err);
  }
  if (removed.thumbKey) {
    try {
      await deleteObject(removed.thumbKey);
    } catch (err) {
      console.error("[media DELETE] R2 thumb cleanup failed", removed.thumbKey, err);
    }
  }

  return NextResponse.json({ ok: true, albumId: removed.albumId });
}
