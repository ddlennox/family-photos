import Link from "next/link";
import { notFound } from "next/navigation";
import NavBar from "@/components/NavBar";
import AlbumCard from "@/components/AlbumCard";
import EmptyState from "@/components/EmptyState";
import NewAlbumButton from "@/components/NewAlbumButton";
import {
  listAlbumsByYear,
  listMediaByAlbum,
  listYears,
} from "@/lib/db";
import {
  AlbumSection,
  SECTION_LABELS,
  SECTION_ORDER,
} from "@/lib/types";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ year: string }>;
}

export default async function YearPage({ params }: Props) {
  const { year: yearParam } = await params;
  const year = Number(yearParam);
  if (!Number.isInteger(year) || year < 1900 || year > 2100) notFound();

  const albums = await listAlbumsByYear(year);

  // Build a quick lookup: albumId -> (cover Media, count)
  const enriched = await Promise.all(
    albums.map(async (a) => {
      const media = await listMediaByAlbum(a.id);
      const cover =
        media.find((m) => m.id === a.coverMediaId) ?? media[0] ?? null;
      return { album: a, cover, count: media.length };
    })
  );

  const grouped = new Map<AlbumSection, typeof enriched>();
  for (const s of SECTION_ORDER) grouped.set(s, []);
  for (const row of enriched) {
    grouped.get(row.album.section)!.push(row);
  }

  const allYears = await listYears();

  return (
    <>
      <NavBar />
      <main className="max-w-6xl mx-auto px-5 md:px-8 pb-28 md:pb-16">
        <section className="pt-6 md:pt-10 pb-6 flex items-baseline justify-between flex-wrap gap-3">
          <div>
            <Link
              href="/years"
              className="text-sm text-ink-500 hover:text-ink-900"
            >
              ← All years
            </Link>
            <h1 className="font-serif text-4xl md:text-5xl text-ink-900 mt-2">
              {year}
            </h1>
          </div>

          {/* Quick year hop */}
          <div className="flex items-center gap-2 flex-wrap">
            {allYears.map((y) => (
              <Link
                key={y}
                href={`/years/${y}`}
                className={
                  "px-3 py-1.5 rounded-full text-sm transition " +
                  (y === year
                    ? "bg-ink-900 text-paper"
                    : "bg-paper-soft text-ink-700 hover:bg-ink-300/40")
                }
              >
                {y}
              </Link>
            ))}
          </div>
        </section>

        <div className="flex justify-end mb-6">
          <div className="hidden md:block">
            <NewAlbumButton defaultYear={year} />
          </div>
        </div>

        {albums.length === 0 ? (
          <EmptyState
            title={`No albums in ${year} yet`}
            body="Create an album and start adding memories to it."
          />
        ) : (
          <div className="space-y-12">
            {SECTION_ORDER.map((s) => {
              const rows = grouped.get(s) ?? [];
              if (rows.length === 0) return null;
              return (
                <section key={s}>
                  <h2 className="text-sm uppercase tracking-wider text-ink-500 mb-4">
                    {SECTION_LABELS[s]}
                  </h2>
                  <div className="album-grid">
                    {rows.map(({ album, cover, count }) => (
                      <AlbumCard
                        key={album.id}
                        album={album}
                        cover={cover}
                        photoCount={count}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {/* Floating button on mobile */}
        <div className="md:hidden">
          <NewAlbumButton defaultYear={year} />
        </div>
      </main>
    </>
  );
}
