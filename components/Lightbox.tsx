"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Media } from "@/lib/types";
import { storage } from "@/lib/storage";

interface Props {
  media: Media[];
  startIndex: number;
  onClose: () => void;
}

export default function Lightbox({ media, startIndex, onClose }: Props) {
  const [index, setIndex] = useState(startIndex);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") setIndex((i) => Math.min(i + 1, media.length - 1));
      else if (e.key === "ArrowLeft") setIndex((i) => Math.max(i - 1, 0));
    }
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [media.length, onClose]);

  const current = media[index];

  function onTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX;
  }
  function onTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) < 40) return;
    if (dx < 0) setIndex((i) => Math.min(i + 1, media.length - 1));
    else setIndex((i) => Math.max(i - 1, 0));
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black flex items-center justify-center"
      onClick={onClose}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* Close */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="absolute top-4 left-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center z-10"
        aria-label="Close"
      >
        ✕
      </button>

      {/* Download */}
      <a
        href={storage.urlFor(current.key)}
        onClick={(e) => e.stopPropagation()}
        download
        className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center z-10"
        aria-label="Download"
      >
        ↓
      </a>

      {/* Prev / next (desktop) */}
      {index > 0 && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setIndex((i) => Math.max(i - 1, 0));
          }}
          className="hidden md:flex absolute left-6 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center z-10"
          aria-label="Previous"
        >
          ‹
        </button>
      )}
      {index < media.length - 1 && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setIndex((i) => Math.min(i + 1, media.length - 1));
          }}
          className="hidden md:flex absolute right-6 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center z-10"
          aria-label="Next"
        >
          ›
        </button>
      )}

      <div
        className="relative w-full h-full flex items-center justify-center p-4 md:p-12"
        onClick={(e) => e.stopPropagation()}
      >
        {current.type === "image" ? (
          <Image
            key={current.id}
            src={storage.urlFor(current.key)}
            alt=""
            fill
            sizes="100vw"
            className="object-contain"
            priority
          />
        ) : (
          <video
            key={current.id}
            src={storage.urlFor(current.key)}
            controls
            playsInline
            className="max-h-full max-w-full"
          />
        )}
      </div>

      {/* Position indicator */}
      <div className="absolute bottom-4 inset-x-0 text-center text-white/70 text-xs select-none">
        {index + 1} / {media.length}
      </div>
    </div>
  );
}
