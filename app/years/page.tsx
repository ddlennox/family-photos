import NavBar from "@/components/NavBar";
import YearTile from "@/components/YearTile";
import EmptyState from "@/components/EmptyState";
import { listAlbums, listMediaByAlbum, listYears } from "@/lib/db";
import { Media } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function YearsPage() {
  const [years, allAlbums] = await Promise.all([listYears(), listAlbums()]);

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

  return (
    <>
      <NavBar />
      <main className="max-w-6xl mx-auto px-5 md:px-8 pb-28 md:pb-16">
        <section className="pt-6 md:pt-10 pb-8">
          <h1 className="font-serif text-4xl md:text-5xl text-ink-900">Years</h1>
          <p className="text-ink-500 mt-2">
            Every year with memories, newest first.
          </p>
        </section>

        {years.length === 0 ? (
          <EmptyState
            title="No years yet"
            body="Upload something and a year will appear here automatically."
            cta={{ label: "Upload", href: "/upload" }}
          />
        ) : (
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
        )}
      </main>
    </>
  );
}
