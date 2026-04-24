#!/bin/bash
# Three small features, one push:
#
#   1. Edit album titles  — pencil icon on the album page, inline edit,
#                           PATCH /api/albums/[id].
#   2. Delete photos/videos — hover-trash on desktop, long-press on mobile,
#                             confirm modal, DELETE /api/media/[id] with
#                             best-effort R2 cleanup. Album-level delete
#                             also wired up on the album header.
#   3. Lightbox feels instant — show the cached thumbnail as a blur backdrop
#                               while the full-res image loads, and preload
#                               N±1 neighbors so a swipe is already cached.
#
# Nothing here changes the upload pipeline. R2 CORS / phase-3 stays as-is.
#
# Run from the hayley-app folder in iTerm.
set -e
cd "$(dirname "$0")"
rm -f .git/index.lock
git add -A
git commit -m "Edit titles, delete media, faster lightbox

Three small UX wins requested after phase 3 shipped:

1. Editable album titles
   - lib/db.ts: updateAlbum(id, { title }) — bumps updated_at.
   - app/api/albums/[id]/route.ts: PATCH handler, 120-char cap, trim.
   - components/AlbumHeader.tsx (new): pencil icon next to the title,
     inline input on click, optimistic update with rollback on failure.

2. Delete photos / videos
   - lib/storage.server.ts: deleteObject(), deleteObjects() (chunked at
     1000, R2's per-call cap).
   - lib/db.ts: deleteMedia(id) returns the freed storage keys and
     clears cover_media_id if the deleted item was the cover.
     listMediaKeysByAlbum(id) for the album-delete cleanup path.
   - app/api/media/[id]/route.ts (new): DELETE — row first, then
     best-effort R2 cleanup (logged, not surfaced).
   - app/api/albums/[id]/route.ts: DELETE now collects R2 keys before
     CASCADE so we don't orphan the objects.
   - components/PhotoGrid.tsx: hover-trash on desktop, long-press
     (500ms) on mobile, confirm modal, optimistic remove + rollback.
   - components/AlbumHeader.tsx: album-level delete with stronger
     confirm copy ('X and all N items… can\\'t be undone') and routes
     up to the year page on success.

3. Lightbox first-open felt sluggish
   - components/Lightbox.tsx: blur-up backdrop using the cached thumb
     (already in browser cache from the grid) → fades in full-res when
     it loads. Plus a useEffect that warms N+1/N-1 image cache so
     swiping feels instant. Skips video preloads to spare phone data.

No DB schema change. Auth still handled entirely by middleware (the
matcher already covers /api/albums/* and /api/media/*)."
git push origin main
echo "✓ Pushed."
