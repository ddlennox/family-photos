"use client";

import Image from "next/image";
import { useState } from "react";
import { Media } from "@/lib/types";
import { storage } from "@/lib/storage";
import Lightbox from "./Lightbox";

interface Props {
  media: Media[];
}

export default function PhotoGrid({ media }: Props) {
  const [openAt, setOpenAt] = useState<number | null>(null);

  if (media.length === 0) {
    return (
      <div className="text-center text-ink-500 py-16">
        No photos in this album yet.
      </div>
    );
  }

  return (
    <>
      <div className="photo-grid">
        {media.map((m, i) => (
          <button
            key={m.id}
            onClick={() => setOpenAt(i)}
            className="tile aspect-square block focus:outline-none focus:ring-2 focus:ring-accent/40"
            aria-label={`Open ${m.type} ${i + 1} of ${media.length}`}
          >
            <Image
              src={storage.urlFor(m.thumbKey ?? m.key)}
              alt=""
              fill
              sizes="(min-width: 768px) 22vw, 45vw"
              className="object-cover"
            />
            {m.type === "video" && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-10 h-10 rounded-full bg-black/60 flex items-center justify-center">
                  <span className="block w-0 h-0 border-l-[10px] border-l-white border-y-[7px] border-y-transparent ml-1" />
                </div>
              </div>
            )}
          </button>
        ))}
      </div>
      {openAt !== null && (
        <Lightbox
          media={media}
          startIndex={openAt}
          onClose={() => setOpenAt(null)}
        />
      )}
    </>
  );
}
