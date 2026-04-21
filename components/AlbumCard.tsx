import Link from "next/link";
import Image from "next/image";
import { Album, Media } from "@/lib/types";
import { storage } from "@/lib/storage";

interface Props {
  album: Album;
  cover?: Media | null;
  photoCount: number;
}

const MONTH = [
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

export default function AlbumCard({ album, cover, photoCount }: Props) {
  const monthLabel = cover
    ? `${MONTH[new Date(cover.takenAt).getUTCMonth()]} ${album.year}`
    : `${album.year}`;

  return (
    <Link
      href={`/years/${album.year}/${album.id}`}
      className="tile block aspect-[4/5]"
    >
      {cover ? (
        <Image
          src={storage.urlFor(cover.thumbKey ?? cover.key)}
          alt={album.title}
          fill
          sizes="(min-width: 1200px) 22vw, (min-width: 768px) 30vw, 45vw"
          className="object-cover transition duration-300 group-hover:scale-[1.02]"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-paper-soft to-ink-300/40" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4 text-paper">
        <div className="font-medium text-lg leading-tight">{album.title}</div>
        <div className="text-xs opacity-80 mt-1">
          {monthLabel} · {photoCount} {photoCount === 1 ? "photo" : "photos"}
        </div>
      </div>
    </Link>
  );
}
