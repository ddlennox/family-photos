import NavBar from "@/components/NavBar";
import YearTile from "@/components/YearTile";
import AlbumCard from "@/components/AlbumCard";
import EmptyState from "@/components/EmptyState";
import {
  listAlbums,
  listMediaByAlbum,
  listRecentAlbums,
  listYears,
} from "@/lib/db";
import { Media } from "@/lib/types";

export const dynamic = "force-dynamic";

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "Still up?";
  if (h < 12) return "Good morning.";
  if (h < 18) return "Good afternoon.";
  return "Good evening.";
}

export default async function HomePage() {
  const [years, recent, allAlbums] = await Promise.all([
    listYears(),
    listRecentAlbums(6),
    listAlbums(),
  ]);

  // Build mosaic previews per year (up to 4 cover-ish shots).
  const mosaicByYear = new Map<number, Media[]>();
  for (const y of years) {
    const albumsThisYear = allAlbums.filter((a) => a.year === y);
    const picks: Media[] = [];
    for (const alb of albumsThisYear) {
      const media = await listMediaByAlbum(alb.id);
      if (media.length > 0) picks.push(media[0]);
      if (picks.length >= 4) break;
    }
    mosaicByYear.set(y, picks);
  }

  // Cover lookups for recent album strip.
  const recentWithCover = await Promise.all(
    recent.map(async (a) => {
      const media = await listMediaByAlbum(a.id);
      const cover =
        media.find((m) => m.id === a.coverMediaId) ?? media[0] ?? null;
      return { album: a, cover, count: media.length };
    })
  );

  const empty = years.length === 0 && recent.length === 0;

  return (
    <>
      <NavBar />
      <main className="max-w-6xl mx-auto px-5 md:px-8 pb-28 md:pb-16">
        <section className="pt-6 md:pt-10 pb-8">
          <h1 className="font-serif text-4xl md:text-5xl text-ink-900">
            {greeting()}
          </h1>
          <p className="text-ink-500 mt-2 md:mt-3">
            Family memories, in one place.
          </p>
        </section>

        {empty ? (
          <EmptyState
            title="Nothing here yet"
            body="Upload a few photos to get started — your years and albums will appear here."
            cta={{ label: "Upload", href: "/upload" }}
          />
        ) : (
          <>
            {recentWithCover.length > 0 && (
              <section className="mb-12">
                <div className="flex items-baseline justify-between mb-4">
                  <h2 className="text-sm uppercase tracking-wider text-ink-500">
                    Recent
                  </h2>
                </div>
                <div className="flex gap-4 overflow-x-auto -mx-5 px-5 md:mx-0 md:px-0 md:grid md:grid-cols-3 md:gap-5 snap-x snap-mandatory">
                  {recentWithCover.map(({ album, cover, count }) => (
                    <div
                      key={album.id}
                      className="min-w-[260px] md:min-w-0 snap-start"
                    >
                      <AlbumCard
                        album={album}
                        cover={cover}
                        photoCount={count}
                      />
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <div className="flex items-baseline justify-between mb-4">
                <h2 className="text-sm uppercase tracking-wider text-ink-500">
                  Years
                </h2>
              </div>
              <div className="grid gap-4 grid-cols-2 md:grid-cols-3">
                {years.map((y, idx) => (
                  <YearTile
                    key={y}
                    year={y}
                    mosaic={mosaicByYear.get(y) ?? []}
                    featured={idx === 0}
                  />
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}
