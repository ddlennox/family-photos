import NavBar from "@/components/NavBar";
import UploadDropzone from "@/components/UploadDropzone";

export const dynamic = "force-dynamic";

export default function UploadPage() {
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

        <UploadDropzone />
      </main>
    </>
  );
}
