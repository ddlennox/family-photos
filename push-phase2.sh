#!/bin/bash
# Phase 2 round-2 commit + push — run from the hayley-app folder in iTerm.
# Two fixes:
#   1. Video thumbnails. Next.js 15 webpack-bundles ffmpeg-static and
#      rewrites __dirname, so at runtime `require('ffmpeg-static')` returned
#      a path that didn't exist — extraction silently failed. Fall back to
#      system /usr/bin/ffmpeg (Render's image has it) with existsSync check.
#   2. Raise the per-file upload limit from 2GB → 5GB and maxDuration
#      300s → 900s so 2.5GB-ish videos actually fit.
set -e
cd "$(dirname "$0")"
rm -f .git/index.lock
git add -A
git commit -m "Fix: video thumbnails + larger upload limit

ffmpeg-static gets webpack-bundled by Next 15, so its __dirname-based
path resolves to a non-existent location at runtime. Fall back to the
system /usr/bin/ffmpeg (and /usr/bin/ffprobe) via existsSync checks —
Render's Debian image has both. This unbreaks video thumbnails.

Also bump fileSize limit from 2GB to 5GB and maxDuration from 5min
to 15min so 2.5GB family videos don't get rejected."
git push origin main
echo "✓ Pushed — Render will redeploy in ~1 minute."
