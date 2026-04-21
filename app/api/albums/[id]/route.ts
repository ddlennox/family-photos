import { NextResponse } from "next/server";
import { deleteAlbum, getAlbum } from "@/lib/db";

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

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  await deleteAlbum(id);
  return NextResponse.json({ ok: true });
}
