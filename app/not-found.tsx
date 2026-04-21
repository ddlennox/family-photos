import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
      <h1 className="font-serif text-5xl text-ink-900">Not here.</h1>
      <p className="text-ink-500 mt-3">
        That page doesn&rsquo;t exist or was moved.
      </p>
      <Link
        href="/"
        className="mt-8 inline-flex items-center gap-2 px-5 py-3 rounded-full bg-ink-900 text-paper text-sm hover:opacity-90 transition"
      >
        Go home →
      </Link>
    </main>
  );
}
