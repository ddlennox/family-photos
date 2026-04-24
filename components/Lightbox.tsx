"use client";

// Fullscreen photo/video viewer.
//
// Two performance tricks make first-open feel instant on slow connections:
//
// 1. Blur-up backdrop. We already have a small JPEG thumbnail at thumbKey,
//    so we paint that first (scaled + blurred) and fade in the full-res
//    image once it loads. The user always sees *something* immediately.
//
// 2. Neighbor preload. As soon as the user lands on index N, we kick off
//    background image fetches for N-1 and N+1. By the time they swipe,
//    those are already in the browser cache so the next image is instant.
//
// Videos skip both tricks — the <video> element handles its own buffering.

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

  // Preload the neighbours' full-res images so a swipe is already cached.
  // Plain Image() requests warm the HTTP cache without rendering anything.
  // Skip videos — preloading a multi-MB MP4 just to maybe-watch it is rude
  // to whoever's on a phone plan.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const targets: number[] = [];
    if (index + 1 < media.length) targets.push(index + 1);
    if (index - 1 >= 0) targets.push(index - 1);
    const refs: HTMLImageElement[] = [];
    for (const n of targets) {
      const m = media[n];
      if (!m || m.type !== "image") continue;
      const img = new window.Image();
      img.decoding = "async";
      img.src = storage.urlFor(m.key);
      refs.push(img);
    }
    return () => {
      // Cancel in-flight loads when the user moves on quickly.
      for (const img of refs) img.src = "";
    };
  }, [index, media]);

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
          <Slide media={current} />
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

/**
 * Renders the current image with a blur-up backdrop. Both layers fill the
 * viewport with object-contain so portrait/landscape both look right. The
 * thumbnail is upscaled and blurred — barely noticeable as "low quality"
 * once the full-res image fades in on top.
 */
function Slide({ media }: { media: Media }) {
  const [fullLoaded, setFullLoaded] = useState(false);
  // Reset the loaded flag whenever the slide changes so the blur backdrop
  // shows again instead of flashing the previous photo.
  useEffect(() => {
    setFullLoaded(false);
  }, [media.id]);

  const fullUrl = storage.urlFor(media.key);
  const thumbUrl = storage.urlFor(media.thumbKey ?? media.key);

  return (
    <>
      {/* Blur backdrop — only shown while the full-res image hasn't arrived.
          It uses the cached thumbnail (already loaded by PhotoGrid) so it's
          essentially instant on first open. */}
      {!fullLoaded && media.thumbKey && (
        <Image
          key={`blur-${media.id}`}
          src={thumbUrl}
          alt=""
          fill
          sizes="100vw"
          className="object-contain blur-2xl scale-110 opacity-80"
          priority
        />
      )}
      <Image
        key={`full-${media.id}`}
        src={fullUrl}
        alt=""
        fill
        sizes="100vw"
        className={
          "object-contain transition-opacity duration-300 " +
          (fullLoaded ? "opacity-100" : "opacity-0")
        }
        onLoad={() => setFullLoaded(true)}
        priority
      />
    </>
  );
}
