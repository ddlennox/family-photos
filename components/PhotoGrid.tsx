"use client";

// Album grid with two interactions on each tile:
//   - tap/click  → opens the lightbox
//   - hover (desktop) / long-press (mobile) → reveals a small trash button
//
// We keep a local copy of `media` so deletes can be optimistic — the tile
// vanishes immediately, and we only call router.refresh() after the API
// confirms. Errors snap the row back in.

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Media } from "@/lib/types";
import { storage } from "@/lib/storage";
import Lightbox from "./Lightbox";

interface Props {
  media: Media[];
}

const LONG_PRESS_MS = 500;

export default function PhotoGrid({ media }: Props) {
  const router = useRouter();
  const [items, setItems] = useState(media);
  const [openAt, setOpenAt] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<Media | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The grid prop is the fresh server list; keep our optimistic state synced
  // when navigation/refresh changes it.
  useEffect(() => {
    setItems(media);
  }, [media]);

  if (items.length === 0) {
    return (
      <div className="text-center text-ink-500 py-16">
        No photos in this album yet.
      </div>
    );
  }

  async function doDelete(target: Media) {
    setDeleting(true);
    setError(null);
    const previous = items;
    setItems((cur) => cur.filter((m) => m.id !== target.id));
    try {
      const res = await fetch(`/api/media/${target.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Couldn't delete");
      }
      setConfirming(null);
      // Refresh so cover/thumbs/sidebar counts update everywhere.
      router.refresh();
    } catch (err) {
      setItems(previous);
      setError(err instanceof Error ? err.message : "Couldn't delete");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="photo-grid">
        {items.map((m, i) => (
          <Tile
            key={m.id}
            media={m}
            index={i}
            total={items.length}
            onOpen={() => setOpenAt(i)}
            onRequestDelete={() => {
              setConfirming(m);
              setError(null);
            }}
          />
        ))}
      </div>

      {openAt !== null && items[openAt] && (
        <Lightbox
          media={items}
          startIndex={openAt}
          onClose={() => setOpenAt(null)}
        />
      )}

      {confirming && (
        <div
          className="fixed inset-0 z-50 bg-ink-900/30 backdrop-blur-sm flex items-end md:items-center justify-center p-4"
          onClick={() => !deleting && setConfirming(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-paper rounded-3xl p-6 shadow-lift"
          >
            <h3 className="font-serif text-xl mb-2">
              Delete this {confirming.type === "video" ? "video" : "photo"}?
            </h3>
            <p className="text-ink-500 text-sm">This can't be undone.</p>

            {error && <div className="mt-4 text-sm text-accent">{error}</div>}

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirming(null)}
                disabled={deleting}
                className="px-4 py-2.5 rounded-full text-ink-500 hover:text-ink-900 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => doDelete(confirming)}
                disabled={deleting}
                className="px-4 py-2.5 rounded-full bg-accent text-paper text-sm hover:opacity-90 disabled:opacity-40"
              >
                {deleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

interface TileProps {
  media: Media;
  index: number;
  total: number;
  onOpen: () => void;
  onRequestDelete: () => void;
}

function Tile({ media, index, total, onOpen, onRequestDelete }: TileProps) {
  // Long-press state for touch devices. We start a 500ms timer on touchstart;
  // if a touchmove or touchend beats it, the press is cancelled and we treat
  // it as a normal tap. Otherwise the trash button is shown and we suppress
  // the next click so the lightbox doesn't open.
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [longPressed, setLongPressed] = useState(false);
  const suppressClick = useRef(false);

  function clearTimer() {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }

  function onTouchStart() {
    suppressClick.current = false;
    clearTimer();
    longPressTimer.current = setTimeout(() => {
      setLongPressed(true);
      suppressClick.current = true;
    }, LONG_PRESS_MS);
  }

  function onTouchMoveOrEnd() {
    clearTimer();
  }

  function onClick(e: React.MouseEvent) {
    if (suppressClick.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClick.current = false;
      return;
    }
    onOpen();
  }

  return (
    <div
      className="tile aspect-square block group relative"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMoveOrEnd}
      onTouchEnd={onTouchMoveOrEnd}
      onTouchCancel={onTouchMoveOrEnd}
    >
      <button
        type="button"
        onClick={onClick}
        className="absolute inset-0 focus:outline-none focus:ring-2 focus:ring-accent/40"
        aria-label={`Open ${media.type} ${index + 1} of ${total}`}
      >
        <Image
          src={storage.urlFor(media.thumbKey ?? media.key)}
          alt=""
          fill
          sizes="(min-width: 768px) 22vw, 45vw"
          className="object-cover"
        />
        {media.type === "video" && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-10 h-10 rounded-full bg-black/60 flex items-center justify-center">
              <span className="block w-0 h-0 border-l-[10px] border-l-white border-y-[7px] border-y-transparent ml-1" />
            </div>
          </div>
        )}
      </button>

      {/* Trash overlay. Hidden by default; visible on hover (desktop) or
          after a long-press (mobile). pointer-events stays on so we can
          actually click it. */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setLongPressed(false);
          onRequestDelete();
        }}
        className={
          "absolute top-2 right-2 z-10 w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center backdrop-blur-sm shadow-md transition " +
          "md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100 hover:bg-accent " +
          (longPressed ? "opacity-100" : "opacity-0 md:opacity-0")
        }
        aria-label="Delete"
        title="Delete"
      >
        <TrashIcon />
      </button>

      {/* Mobile-only: when long-pressed, dim the tile a touch so the user
          knows they're in "manage" mode. Tapping anywhere else clears it. */}
      {longPressed && (
        <button
          type="button"
          aria-label="Cancel"
          className="md:hidden absolute inset-0 z-0 bg-black/20"
          onClick={(e) => {
            e.stopPropagation();
            setLongPressed(false);
          }}
        />
      )}
    </div>
  );
}

function TrashIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 6h18" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M19 6 18 20a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}
