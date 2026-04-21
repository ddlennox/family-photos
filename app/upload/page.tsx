import NavBar from "@/components/NavBar";
import UploadDropzone from "@/components/UploadDropzone";
import { listAlbums } from "@/lib/db";

export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<{ album?: string }>;
}

export default async function UploadPage({ searchParams }: Props) {
  const albums = await listAlbums();
  const { album: preselected } = await searchParams;

  return (
    <>
      <NavBar />
      <main className="max-w-3xl mx-auto px-5 md:px-8 pb-28 md:pb-16">
        <section className="pt-6 md:pt-10 pb-8">
          <h1 className="font-serif text-4xl md:text-5xl text-ink-900">
            Upload
          </h1>
          <p className="text-ink-500 mt-2">
            Drop in photos and videos — we&rsquo;ll sort the rest.
          </p>
        </section>

        <UploadDropzone
          albums={albums}
          preselectedAlbumId={preselected ?? null}
        />
      </main>
    </>
  );
}
