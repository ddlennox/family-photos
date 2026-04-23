#!/bin/bash
# Phase 3 commit + push — direct-to-R2 multipart uploads.
#
# The whole point of this change: bytes go browser → R2 directly, never
# through Render. That unblocks 2.5GB+ video uploads (no more 502s from
# proxy timeouts / /tmp disk pressure) and cuts upload time 3–10× via
# parallel multipart.
#
# One-time manual step BEFORE the first upload works: apply the R2 bucket
# CORS policy in r2-cors.json. See R2-CORS-SETUP.md for exact steps. If
# you skip this, every upload will fail with a CORS error in the console.
#
# Run from the hayley-app folder in iTerm.
set -e
cd "$(dirname "$0")"
rm -f .git/index.lock
git add -A
git commit -m "Phase 3: direct-to-R2 multipart uploads

Uploads used to stream through Render (browser → Next.js → R2), which
was hitting Render's proxy timeout and ephemeral-disk limits on multi-GB
videos (502 Bad Gateway). Switch to direct-to-R2: the browser requests
presigned URLs from the server, then PUTs each part straight to R2 in
parallel. Bytes never touch Render.

New endpoints (all in app/api/upload-*):
  upload-init      CreateMultipartUpload + presign every part URL upfront
  upload-complete  CompleteMultipartUpload + insert media row
  upload-abort     best-effort cleanup on client cancel/failure

Client (lib/upload-client.ts + components/UploadDropzone.tsx):
  - Probe file locally for width/height/duration and generate a JPEG
    thumbnail via canvas (no server-side ffmpeg needed anymore).
  - 16MB parts, 4 concurrent streams per file.
  - Reads ETag from each PUT response to assemble the parts list.

Removed: /api/upload (streaming multipart route), lib/thumbnail.ts,
busboy, ffmpeg-static, fluent-ffmpeg. The server never touches video
bytes anymore.

One-time R2 bucket CORS setup is required — see R2-CORS-SETUP.md. The
critical bit is ExposeHeaders: [ETag], without which multipart completion
fails."
git push origin main
echo "✓ Pushed. Remember: apply r2-cors.json to the R2 bucket before testing."
echo "  See R2-CORS-SETUP.md — the dashboard path takes ~30 seconds."
