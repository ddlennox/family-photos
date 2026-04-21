#!/bin/bash
# Phase 2 bug-fix commit + push — run from the hayley-app folder in iTerm.
# Fixes two issues from the first iPhone test:
#   1. Uploads >10MB failed because Next.js middleware buffers request
#      bodies (10MB cap). /api/upload is now excluded from the matcher
#      and does its own session-cookie check.
#   2. Thumbnails showed ? icons because R2_PUBLIC_URL isn't inlined
#      into the client bundle (non-NEXT_PUBLIC_* env vars aren't).
#      The env-var fix (add NEXT_PUBLIC_R2_PUBLIC_URL on Render) is
#      separate from this commit.
set -e
cd "$(dirname "$0")"
rm -f .git/index.lock
git add -A
git commit -m "Fix: 10MB upload limit + auth for /api/upload

Next.js middleware buffers request bodies with a 10MB default cap,
so any multi-file or video upload was rejected before reaching our
streaming busboy parser. Exclude /api/upload from the middleware
matcher and authenticate the route handler itself against the same
hayley_session cookie, using shared Web-Crypto HMAC verification
(lib/session.ts) that works in both edge and node runtimes."
git push origin main
echo "✓ Bug-fix pushed — Render will auto-deploy in ~1 minute."
