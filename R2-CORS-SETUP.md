# R2 bucket CORS — one-time setup for phase 3

Phase 3 uploads go **direct from the browser to R2**, so the R2 bucket
has to allow cross-origin PUTs from `hayley.onrender.com`. Without this,
every upload part will fail with a browser CORS error (no `Access-Control-Allow-Origin`).

The critical bit is **`ExposeHeaders: ["ETag"]`** — multipart upload
completion relies on the browser reading the ETag response header from
each part PUT. If `ExposeHeaders` is missing, every upload will fail at
step 1 part 1 with: *"R2 did not expose the ETag header."*

## Apply once — Cloudflare dashboard (easiest)

1. Log in to https://dash.cloudflare.com
2. **R2 Object Storage** → select your bucket
3. **Settings** tab → **CORS Policy** → **Add CORS policy**
4. Paste the JSON from [`r2-cors.json`](./r2-cors.json) in this folder
5. Save

Verify with the R2 bucket **Metrics** tab or by running an upload after
deploy — browser devtools should show `PUT` requests to `pub-*.r2.dev`
with `access-control-allow-origin: https://hayley.onrender.com` in the
response headers.

## Apply via Wrangler (alternative)

```sh
# From the hayley-app folder:
npx wrangler r2 bucket cors put <bucket-name> --file r2-cors.json
```

## If your custom domain changes

Add it to `AllowedOrigins` in `r2-cors.json` and re-apply. The list is
small on purpose — only hosts we actually upload from belong here.
