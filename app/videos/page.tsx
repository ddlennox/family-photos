import NavBar from "@/components/NavBar";
import PhotoGrid from "@/components/PhotoGrid";
import EmptyState from "@/components/EmptyState";
import { listRandomFeed } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function VideosPage() {
  const media = await listRandomFeed(120);

  return (
    <>
      <NavBar />
      <main className="max-w-[1400px] mx-auto px-5 md:px-8 pb-28 md:pb-16">
        <section className="pt-6 md:pt-10 pb-8">
          <h1 className="font-serif text-4xl md:text-5xl text-ink-900">
            Videos &amp; Random
          </h1>
          <p className="text-ink-500 mt-2">
            Everything that didn&rsquo;t belong to a specific album.
          </p>
        </section>

        {media.length === 0 ? (
          <EmptyState
            title="Nothing random yet"
            body="Uploads that aren't assigned to an album land here."
            cta={{ label: "Upload", href: "/upload" }}
          />
        ) : (
          <PhotoGrid media={media} />
        )}
      </main>
    </>
  );
}
