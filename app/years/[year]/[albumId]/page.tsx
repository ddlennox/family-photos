import Link from "next/link";
import { notFound } from "next/navigation";
import NavBar from "@/components/NavBar";
import PhotoGrid from "@/components/PhotoGrid";
import { getAlbum, listMediaByAlbum } from "@/lib/db";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ year: string; albumId: string }>;
}

const MONTH_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export default async function AlbumPage({ params }: Props) {
  const { year: yearParam, albumId } = await params;
  const album = await getAlbum(albumId);
  if (!album) notFound();
  if (String(album.year) !== yearParam) notFound();

  const media = await listMediaByAlbum(album.id);
  const firstTaken = media[0]?.takenAt;
  const monthLabel = firstTaken
    ? `${MONTH_LONG[new Date(firstTaken).getUTCMonth()]} ${album.year}`
    : `${album.year}`;
  const photos = media.filter((m) => m.type === "image").length;
  const videos = media.filter((m) => m.type === "video").length;

  return (
    <>
      <NavBar />
      <main className="max-w-[1400px] mx-auto px-5 md:px-8 pb-28 md:pb-16">
        <section className="pt-6 md:pt-10 pb-8">
          <Link
            href={`/years/${album.year}`}
            className="text-sm text-ink-500 hover:text-ink-900"
          >
            ← {album.year}
          </Link>
          <h1 className="font-serif text-4xl md:text-5xl text-ink-900 mt-2">
            {album.title}
          </h1>
          <p className="text-ink-500 mt-2">
            {monthLabel} · {photos} {photos === 1 ? "photo" : "photos"}
            {videos > 0
              ? ` · ${videos} ${videos === 1 ? "video" : "videos"}`
              : ""}
          </p>
        </section>

        <PhotoGrid media={media} />
      </main>
    </>
  );
}
