import Link from "next/link";

interface Props {
  title: string;
  body?: string;
  cta?: { label: string; href: string };
}

export default function EmptyState({ title, body, cta }: Props) {
  return (
    <div className="flex flex-col items-center text-center py-24 px-6">
      <div className="w-16 h-16 rounded-full bg-paper-soft mb-6" aria-hidden />
      <h2 className="font-serif text-2xl text-ink-900">{title}</h2>
      {body && (
        <p className="mt-3 max-w-sm text-ink-500 leading-relaxed">{body}</p>
      )}
      {cta && (
        <Link
          href={cta.href}
          className="mt-8 inline-flex items-center gap-2 px-5 py-3 rounded-full bg-ink-900 text-paper text-sm hover:opacity-90 transition"
        >
          {cta.label} →
        </Link>
      )}
    </div>
  );
}
