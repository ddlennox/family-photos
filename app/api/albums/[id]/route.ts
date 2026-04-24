// Per-album CRUD. Authentication is handled by middleware (the matcher
// covers /api/albums/*), so handlers can assume the request is from a
// logged-in family member.

import { NextResponse } from "next/server";
import {
  deleteAlbum,
  getAlbum,
  listMediaKeysByAlbum,
  updateAlbum,
} from "@/lib/db";
import { deleteObjects } from "@/lib/storage.server";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const album = await getAlbum(id);
  if (!album) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ album });
}

/** Rename an album. Currently the only patchable field is `title`. */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  let body: { title?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }

  const title = (body.title ?? "").trim();
  if (!title) {
    return NextResponse.json({ error: "Title is required" }, { status: 400 });
  }
  if (title.length > 120) {
    return NextResponse.json({ error: "Title is too long" }, { status: 400 });
  }

  const album = await updateAlbum(id, { title });
  if (!album) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ album });
}

/**
 * Delete an album and all its media. We collect R2 keys *before* the
 * Postgres CASCADE removes the rows — otherwise we'd lose track of the
 * objects and orphan them. R2 failures are logged but not surfaced; the
 * album-row delete succeeds either way so the user sees the album disappear.
 */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const album = await getAlbum(id);
  if (!album) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const keys = await listMediaKeysByAlbum(id);
  await deleteAlbum(id);

  if (keys.length > 0) {
    try {
      await deleteObjects(keys);
    } catch (err) {
      console.error("[albums DELETE] R2 cleanup failed for", id, err);
    }
  }

  return NextResponse.json({ ok: true });
}
