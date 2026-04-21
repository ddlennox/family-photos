import { NextResponse } from "next/server";
import { createAlbum, listAlbums } from "@/lib/db";
import { AlbumSection } from "@/lib/types";

export const runtime = "nodejs";

export async function GET() {
  const albums = await listAlbums();
  return NextResponse.json({ albums });
}

export async function POST(req: Request) {
  let body: { title?: string; year?: number; section?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }

  const title = (body.title ?? "").trim();
  const year = Number(body.year);
  const section = body.section as AlbumSection;

  if (!title) return NextResponse.json({ error: "Title is required" }, { status: 400 });
  if (!Number.isInteger(year) || year < 1900 || year > 2100) {
    return NextResponse.json({ error: "Year is out of range" }, { status: 400 });
  }
  if (!["holidays", "events", "general", "random"].includes(section)) {
    return NextResponse.json({ error: "Invalid section" }, { status: 400 });
  }

  const album = await createAlbum({ title, year, section });
  return NextResponse.json({ album }, { status: 201 });
}
