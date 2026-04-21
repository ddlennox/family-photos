#!/bin/bash
# Phase 2 commit + push — run once from the hayley-app folder.
# Removes the stale index.lock, stages everything, commits, pushes.
set -e
cd "$(dirname "$0")"
rm -f .git/index.lock
git add -A
git commit -m "Phase 2: real uploads via Cloudflare R2 + ffmpeg thumbnails

Adds a streaming multipart upload endpoint (busboy → /tmp → R2) with
per-file progress, video thumbnail extraction via ffmpeg-static, and
a client dropzone that XHR-uploads with progress and redirects into
the album on success.

Storage split into lib/storage.ts (client-safe urlFor) and
lib/storage.server.ts (server-only R2 writes via @aws-sdk/lib-storage
multipart Upload). Next image optimizer allowlisted for r2.dev."
git push origin main
echo "✓ Phase 2 pushed — Render will auto-deploy in ~1 minute."
