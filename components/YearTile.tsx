import Link from "next/link";
import Image from "next/image";
import { Media } from "@/lib/types";
import { storage } from "@/lib/storage";

interface Props {
  year: number;
  mosaic: Media[]; // up to four items
  featured?: boolean;
}

export default function YearTile({ year, mosaic, featured }: Props) {
  const tiles = mosaic.slice(0, 4);
  while (tiles.length < 4) tiles.push(null as unknown as Media);

  return (
    <Link
      href={`/years/${year}`}
      className={
        "tile block " + (featured ? "aspect-[5/4]" : "aspect-square")
      }
    >
      <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-[2px]">
        {tiles.map((m, i) => (
          <div key={i} className="relative bg-paper-soft">
            {m ? (
              <Image
                src={storage.urlFor(m.thumbKey ?? m.key)}
                alt=""
                fill
                sizes="(min-width: 1200px) 22vw, (min-width: 768px) 30vw, 45vw"
                className="object-cover"
              />
            ) : null}
          </div>
        ))}
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/5 to-transparent" />
      <div className="absolute inset-0 flex items-end p-5">
        <span
          className={
            "font-serif text-paper drop-shadow " +
            (featured ? "text-5xl md:text-6xl" : "text-3xl md:text-4xl")
          }
        >
          {year}
        </span>
      </div>
    </Link>
  );
}
