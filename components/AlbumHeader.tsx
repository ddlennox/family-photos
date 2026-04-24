"use client";

// Header for an album page: editable title + delete-album action.
//
// The title is plain text by default and switches to an inline input on
// pencil-click. We do an optimistic UI update — the new title appears
// immediately, then router.refresh() pulls authoritative state. Failure
// rolls back to the old value and surfaces the error inline.
//
// Delete is a hard action: confirmation modal, types nothing back. After
// success we route up to the year page.

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

interface Props {
  albumId: string;
  initialTitle: string;
  year: number;
  /** Number of media rows in this album. Drives the delete-confirm copy. */
  mediaCount: number;
  meta: string;
}

export default function AlbumHeader({
  albumId,
  initialTitle,
  year,
  mediaCount,
  meta,
}: Props) {
  const router = useRouter();

  // Title editing state
  const [title, setTitle] = useState(initialTitle);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initialTitle);
  const [savingTitle, setSavingTitle] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Delete state
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // If parent re-renders with a fresh title (e.g. after router.refresh),
  // adopt it as the new baseline so the edit input shows the saved value.
  useEffect(() => {
    if (!editing) setTitle(initialTitle);
  }, [initialTitle, editing]);

  function startEditing() {
    setDraft(title);
    setTitleError(null);
    setEditing(true);
    // Focus + select after the next paint so the input exists.
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }

  function cancelEditing() {
    setEditing(false);
    setTitleError(null);
  }

  async function saveTitle() {
    const next = draft.trim();
    if (!next) {
      setTitleError("Title can't be empty.");
      return;
    }
    if (next === title) {
      setEditing(false);
      return;
    }
    setSavingTitle(true);
    setTitleError(null);
    const previous = title;
    setTitle(next); // optimistic
    try {
      const res = await fetch(`/api/albums/${albumId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: next }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Couldn't save the new title");
      }
      setEditing(false);
      start(() => router.refresh());
    } catch (err) {
      setTitle(previous); // rollback
      setTitleError(err instanceof Error ? err.message : "Couldn't save");
    } finally {
      setSavingTitle(false);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/albums/${albumId}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Couldn't delete the album");
      }
      // Bounce back to the year so the user doesn't sit on a deleted page.
      router.push(`/years/${year}`);
      router.refresh();
    } catch (err) {
      setDeleting(false);
      setDeleteError(err instanceof Error ? err.message : "Couldn't delete");
    }
  }

  return (
    <>
      <div className="flex items-start gap-3">
        {editing ? (
          <div className="flex-1">
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  saveTitle();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  cancelEditing();
                }
              }}
              disabled={savingTitle}
              maxLength={120}
              className="w-full font-serif text-4xl md:text-5xl text-ink-900 bg-transparent border-b border-ink-300 focus:border-ink-900 focus:outline-none pb-1 disabled:opacity-50"
              aria-label="Album title"
            />
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={saveTitle}
                disabled={savingTitle || draft.trim().length === 0}
                className="px-4 py-2 rounded-full bg-ink-900 text-paper text-sm hover:opacity-90 disabled:opacity-40"
              >
                {savingTitle ? "Saving…" : "Save"}
              </button>
              <button
                type="button"
                onClick={cancelEditing}
                disabled={savingTitle}
                className="px-4 py-2 rounded-full text-ink-500 hover:text-ink-900 text-sm"
              >
                Cancel
              </button>
              {titleError && (
                <span className="text-sm text-accent">{titleError}</span>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-serif text-4xl md:text-5xl text-ink-900 truncate">
                {title}
              </h1>
              <button
                type="button"
                onClick={startEditing}
                aria-label="Edit album title"
                title="Edit title"
                className="shrink-0 w-9 h-9 rounded-full text-ink-500 hover:text-ink-900 hover:bg-paper-soft flex items-center justify-center transition"
              >
                {/* Simple pencil glyph — keeps the bundle clean */}
                <PencilIcon />
              </button>
            </div>
            <p className="text-ink-500 mt-2">{meta}</p>
          </div>
        )}

        {!editing && (
          <button
            type="button"
            onClick={() => {
              setConfirmOpen(true);
              setDeleteError(null);
            }}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-sm text-ink-500 hover:text-accent hover:bg-paper-soft transition"
            aria-label="Delete album"
            title="Delete album"
          >
            <TrashIcon />
            <span className="hidden md:inline">Delete</span>
          </button>
        )}
      </div>

      {/* Delete confirmation */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-40 bg-ink-900/30 backdrop-blur-sm flex items-end md:items-center justify-center p-4"
          onClick={() => !deleting && setConfirmOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-paper rounded-3xl p-6 md:p-8 shadow-lift"
          >
            <h3 className="font-serif text-2xl mb-2">Delete this album?</h3>
            <p className="text-ink-500 text-sm">
              {mediaCount === 0
                ? "This album is empty. It will be removed permanently."
                : `“${title}” and all ${mediaCount} ${
                    mediaCount === 1 ? "item" : "items"
                  } inside will be removed permanently. This can't be undone.`}
            </p>

            {deleteError && (
              <div className="mt-4 text-sm text-accent">{deleteError}</div>
            )}

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={deleting}
                className="px-5 py-3 rounded-full text-ink-500 hover:text-ink-900 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleting || pending}
                className="px-5 py-3 rounded-full bg-accent text-paper text-sm hover:opacity-90 disabled:opacity-40"
              >
                {deleting ? "Deleting…" : "Delete album"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function PencilIcon() {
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
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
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
