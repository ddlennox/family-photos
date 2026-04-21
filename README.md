# Hayley — starter repo

Family photo & video sharing, built to feel like Apple Photos for one shared family account.

See [`DESIGN.md`](./DESIGN.md) for the full product design, page hierarchy, architecture, and build plan. This README is just how to run the thing.

---

## Run it locally

```bash
cp .env.example .env.local
# edit .env.local and set APP_PASSWORD, SESSION_SECRET, and DATABASE_URL
npm install
npm run dev
```

Open http://localhost:3000 — you'll be bounced to `/login`. Type the password you put in `.env.local`.

For `DATABASE_URL` grab the **External Database URL** from the Render `hayley-db` dashboard. On first boot the app creates the schema and inserts a small set of demo albums so every screen has something to show; after that, real data is left alone.

---

## What's actually here

| Path | What it is |
|---|---|
| `middleware.ts` | Password gate. Every request is redirected to `/login` unless it carries a valid session cookie. |
| `app/login/page.tsx` | The one-field login screen. |
| `app/page.tsx` | Home. Greeting, recent albums strip, year tiles. |
| `app/years/` | Years index, per-year album grid, per-album photo grid. |
| `app/videos/page.tsx` | Videos & Random feed. |
| `app/upload/page.tsx` | Upload dropzone (UI only in the starter — phase 2 wires it up). |
| `app/api/login`, `app/api/logout`, `app/api/albums` | The four API endpoints the starter needs. |
| `components/` | `NavBar`, `YearTile`, `AlbumCard`, `PhotoGrid`, `Lightbox`, `UploadDropzone`, `NewAlbumButton`, `EmptyState`. |
| `lib/types.ts` | `Album` and `Media` shapes. |
| `lib/auth.ts` | HMAC-signed cookie helpers (Node crypto). |
| `lib/pool.ts` | Postgres pool + idempotent schema/seed migration. |
| `lib/db.ts` | Postgres-backed data layer — same API the UI uses. |
| `lib/storage.ts` | Storage adapter interface. Phase 2 replaces the local impl with R2. |
| `lib/seed.ts` | Demo albums & placeholder photos for the first-run experience. |
| `tailwind.config.ts` | Design tokens — the `paper`, `ink`, and `accent` palette. |

All seven routes from `DESIGN.md` section 2 exist and render real (stub) data. Navigation works. Login works. Album creation writes to `data/db.json`. Lightbox works with keyboard arrows and mobile swipe.

---

## What doesn't work yet (by design)

- **Uploads** — the dropzone accepts files and shows them in a list, but uploading to storage is phase 2. The UI is there so you can see the flow; wiring is deliberate next work.
- **Real auth-sharing with the portal** — set `APP_PASSWORD` to the same value the portal uses and your family types it once per service. A proper token handoff is phase 4.

Each is called out in `DESIGN.md` section 6 with an estimated time cost.

---

## Deploying to Render

1. Push this folder (`hayley-app/`) to a new GitHub repo.
2. In Render: **New +** → **Web Service** → connect the repo.
3. Settings:
   - Root directory: *leave blank if `hayley-app` is the repo root, otherwise set it to `hayley-app`*
   - Build command: `npm ci && npm run build`
   - Start command: `npm start`
   - Instance type: Starter is fine for a family.
4. Environment variables: add `APP_PASSWORD` and `SESSION_SECRET` (generate with `openssl rand -hex 32`).
5. Hit **Deploy**.

The service gets its own subdomain, e.g. `hayley.onrender.com`. Add a card to the portal dashboard pointing at that URL, matching the Deckwash / Signal pattern.

---

## A few opinionated notes

**Why `force-dynamic` on pages?** Because the content changes whenever anyone uploads, and caching would make the app feel broken ("I just added 20 photos and I can't see them"). When you're on Postgres, swap to `revalidate` with tag-based invalidation if you want caching back.

**Why picsum.photos for demo images?** Zero setup, deterministic via `seed/<id>`, and no fake-looking stock-photo models. They show the grid and lightbox working. Delete `lib/seed.ts` once you have real data.

**Why no tests?** Because this is a starter and the surface area is small. Add them as the product grows — start with Playwright for the login + navigation smoke test.

**Why HMAC instead of `jose` / JWT?** A family password doesn't need claims, algorithms, or key rotation. Thirty lines is honest, reviewable, and crash-free.
