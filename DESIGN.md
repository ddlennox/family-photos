# Hayley — Family Photo & Video Sharing

A private, joyful place for the Lennox family to upload and revisit memories. Lives as a new app inside `james-lennox-portal.onrender.com`, alongside Deckwash, Signal, and HxLab.

## The one-sentence pitch

Apple Photos simplicity, private to the family, organised by year → album → photo, with nothing to learn.

---

## 1. Product principles

A few rules to hold the line on as we build. Everything else gets measured against these.

**Photos are the UI.** Every screen is mostly image, with chrome shrunk to the edges. No toolbars that steal attention from a grid of memories.

**Three taps, never more.** Home → Year → Album → Photo is four screens but three taps. Nothing important should be deeper.

**Obvious beats clever.** If a non-technical family member would hesitate for even a moment, the design is wrong. Button labels say what they do ("Upload", "New album") in plain English, not icons-only.

**Nothing social.** No likes, no comments, no shares, no activity feeds, no notifications. The only "social" cue is that the family all sees the same thing, which is enough.

**Mobile-first, desktop-ok.** The family will mostly use this on phones, so layout, taps, and performance are designed for iOS Safari and Android Chrome first. Desktop is a nicer-to-look-at version of the same thing.

---

## 2. UI structure & page hierarchy

The hierarchy is deliberately shallow. Four destinations in the top nav, and most content is reachable from Home in two taps.

```
/                       Home  — hero grid of year tiles + recent albums
/login                  Password gate (invisible once signed in)
/years                  All years (same as Home but without the "recent" strip)
/years/2026             Year page — albums in 2026 (Holidays, Events, General)
/years/2026/spain-trip  Album page — photos + videos, with lightbox on tap
/videos                 Videos & Random — looser bucket, chronological
/upload                 Upload flow — drag/drop or tap to pick files
```

That's it. Seven routes. No settings page, no profile page, no admin, no trash, no tags. If something new is needed later, we add it; we don't add it speculatively.

### Top navigation

A thin bar that's present on every page except the lightbox (which goes fullscreen). On mobile it becomes a bottom tab bar so thumbs can reach it.

```
[Hayley]            Home    Years    Videos    Upload
```

The `Hayley` wordmark on the left links home. The four items on the right are the top-level destinations. A small "Sign out" chip sits in the corner — quiet, not prominent.

---

## 3. Screen-by-screen descriptions

### 3.1 Home (`/`)

The first thing the family sees after signing in. It answers "what's new, and where do I go?".

Layout, top to bottom:

A short warm greeting — `Good afternoon.` — set in a light serif at the top-left to feel less app-ish and more journal-ish. Under it, a thin subtitle: `Family memories, in one place.`

Below that, a **Recent** strip: the last six albums anyone has added to, as large horizontal tiles with a single cover image and a caption ("Spain Trip — July 2026"). Swipeable on mobile.

Below that, the **Years** grid: every year that has content, rendered as large square tiles with a mosaic of four photos inside, the year overlaid in bold. The current year is first and biggest.

No charts, no stats, no "you uploaded 12 photos this week". Just a way in.

### 3.2 Login (`/login`)

One field, one button, centred, soft shadow.

```
Welcome home.

[ Password ____________ ]
[ Continue ]
```

No logo shouting at you, no "Forgot password" link (there's nothing to forget — it's a family password). On success, a cookie is set for 30 days and we redirect to `/`. On failure, the field gently shakes and shows "That's not quite right."

### 3.3 Years index (`/years`)

Same grid as Home's Years section, on its own page with a little more breathing room. Useful as a bookmark target.

### 3.4 Year (`/years/2026`)

A year's albums, grouped into three soft sections:

- **Holidays** — big trips, school holidays, weekends away
- **Events** — birthdays, Christmas, specific occasions
- **General** — everything else that doesn't fit neatly

Each album is a rounded tile showing its cover image, title, month, and a tiny photo count ("48 photos"). The grid is 2-up on mobile, 3-up on tablet, 4-up on desktop.

A floating `+ New album` button sits bottom-right on mobile and top-right on desktop. Tapping it opens a small modal with three fields: title, section (Holidays / Events / General), and an optional date.

### 3.5 Album (`/years/2026/spain-trip`)

The most important screen. This is where memories actually live.

A minimal header: album title in big friendly type, a line of context beneath ("July 2026 · 48 photos · 3 videos"), and a quiet `•••` menu for rename / set cover / delete.

Below that, a dense, edge-to-edge **masonry grid** of all the photos and videos in the album, auto-sorted by date taken (from EXIF) with a fallback to upload time. Videos show a small play badge on the thumbnail. No captions, no filenames, no metadata clutter — just images.

Tapping any tile opens the **lightbox** (section 3.7).

### 3.6 Videos & Random (`/videos`)

A looser bucket. One long reverse-chronological feed of videos and "random" uploads that weren't assigned to an album. Same masonry-grid visual language as an album page, but spanning everything.

If a family member uploads from `/upload` and doesn't pick an album, content lands here by default. This prevents the "I don't know where this goes" hesitation that kills upload flows.

### 3.7 Lightbox (overlay, not a route)

When a photo or video is tapped, it fills the screen with a black backdrop.

- Swipe left/right on mobile to move between items
- Arrow keys on desktop
- Tap outside the image or press Esc to close
- A small chevron at the top-left closes it too
- One download icon in the top-right, nothing else

Videos use the browser's native player controls — no custom chrome. Everything else is invisible until you tap.

### 3.8 Upload (`/upload`)

A single large drag-and-drop zone, or a `Select files` button that opens the native picker (which on iOS means "Photo Library" natively).

Above the zone, two dropdowns: **Year** (defaults to current) and **Album** (defaults to "Videos & Random" so there's always a valid target). A small "Create new album" link next to the album dropdown opens the same modal as section 3.4.

During upload, a thin progress bar per file at the bottom, with thumbnail previews. When everything's done, a success state with two buttons: `View album` and `Upload more`.

No rotation tools, no cropping, no filters. The family's phones already do all of that.

---

## 4. Information architecture

Two entities, one relationship.

**Album** — a named container that lives in a year and a section. Fields: id, title, year, section (holidays/events/general/random), cover media id, created at, updated at.

**Media** — a single photo or video file. Fields: id, album id, type (image/video), storage key (where the bytes live), thumbnail key, width, height, taken at (from EXIF), uploaded at, uploader name (optional), duration (video only).

A media item belongs to exactly one album. An album belongs to exactly one year. "Videos & Random" is itself an album (or a set of albums), not a special code path — it's just the default destination when nothing is picked.

This deliberately avoids tags, folders, multi-album membership, and people-recognition. All of those are tempting and all would make the app harder to use.

---

## 5. Technical architecture

The shape of the stack, chosen for "one person, shipping this weekend".

### Stack

**Frontend + backend:** Next.js 14 (App Router, TypeScript). Single codebase, server components for data fetching, API routes for mutations. Renders to HTML on the server so the first paint is instant even on a slow phone.

**Styling:** Tailwind CSS. Fast to design in, zero runtime cost, easy to stay consistent.

**Auth:** HMAC-signed cookie, validated in a single `middleware.ts`. One env var, `APP_PASSWORD`, shared with the portal so both services accept the same password. The middleware lets through `/login`, `/api/login`, and static assets; everything else redirects to `/login` when the cookie is missing or invalid.

**Database:** Render managed Postgres (smallest instance). Two tables — `albums` and `media`. Accessed via [`@vercel/postgres`](https://vercel.com/docs/storage/vercel-postgres) or plain `pg`. For the starter we ship a simple JSON-file adapter so you can run it end-to-end before the database is wired up.

**Storage:** Cloudflare R2 (S3-compatible, free egress — critical for a gallery where you re-view images often). Uploads go direct from the browser to R2 using pre-signed URLs, so the Next.js server never touches bytes. Thumbnails are generated on first view by a small Next.js API route that pipes through `sharp` and caches the result in R2.

**Deployment:** One new Render Web Service, built from a GitHub repo, auto-deploying on push to `main`. Separate from the portal — so if this breaks, Deckwash and Signal don't care.

### Why this and not something else

**Why not Supabase?** It would genuinely be faster to ship, bundling auth + DB + storage. But you said keep architecture simple and scalable for a solo builder, and going "just Render + Postgres + R2" keeps all your infrastructure in two places you already understand, no new accounts to manage, and no lock-in.

**Why not store photos on Render disk?** Render disks are expensive per GB, slow, and don't scale. R2 is ~$0.015/GB/month with zero egress cost. The break-even is almost immediate.

**Why HMAC-cookie auth, not NextAuth / Clerk / Auth0?** Those are built for per-user accounts and social logins. You want one password for the whole family. Thirty lines of middleware is more honest.

### Sharing auth with the portal

Two services on separate Render subdomains can't share cookies directly (different hostnames). Three realistic paths, in order of simplicity:

1. **Same password, independent cookies** (shipping this). The photo app has its own login, but `APP_PASSWORD` is set to the same value as the portal. The family types the password twice on first visit, once per service, and then it's cookied for 30 days in each. Nearly invisible in practice.
2. **Shared custom domain with subpath cookies** (later). Put the portal and photo app behind a single custom domain like `portal.lennox.family`, with the photo app on `/hayley`. Cookies scoped to the domain work across everything.
3. **Token handoff** (if you want zero extra typing). The portal's "Open app →" button appends a short-lived signed token to the URL; the photo app verifies the token and mints its own cookie. A bit more code, but truly one sign-in.

The starter implements #1. Upgrading to #3 is a weekend's work when you care enough.

### Data flow, in one paragraph

Family member opens `hayley.onrender.com` → middleware sees no cookie → redirects to `/login` → they type the shared password → Next.js API route validates against `APP_PASSWORD` and sets an HMAC-signed cookie → they land on `/` → server component reads recent albums from Postgres → renders HTML → hydrates to a React app → tapping an album fetches media metadata via API route → browser loads image bytes directly from R2 via the CDN.

---

## 6. Build plan

Six phases, each shippable on its own. The app is useful at the end of phase 3.

**Phase 0 — Skeleton (today, ~1 hour).**
Run the starter repo locally. Confirm the password gate works, the four main routes render empty states, and the nav feels right on your phone. This is what I'm giving you now.

**Phase 1 — Albums without media (~1 evening).**
Wire up Render Postgres, replace the JSON-file adapter in `lib/db.ts` with real SQL, implement create / list / rename / delete for albums. No uploads yet. You can click through years and into empty albums.

**Phase 2 — Uploads & viewing (~1 weekend).**
Set up a Cloudflare R2 bucket, add pre-signed URL generation in `/api/upload`, wire `UploadDropzone` to talk to R2, generate thumbnails via `sharp`, render the masonry grid on the album page, build the lightbox. This is the moment the app becomes real. Deploy to Render.

**Phase 3 — Polish (~1 evening).**
EXIF date extraction for auto-sort, cover image selection, the Videos & Random default flow, nicer empty states, loading skeletons, search by album name.

**Phase 4 — Portal integration (~1 evening).**
Add the "Hayley" card to the portal dashboard. Optionally upgrade to token-handoff auth so family members sign in once. Add a favicon and touch icons so it looks right when saved to the home screen.

**Phase 5 — Hardening (as needed).**
Back up Postgres to R2 nightly. Rate-limit `/api/login` to defeat brute force. Add a small `/api/health` endpoint for Render's health checks. Consider a cold-storage lifecycle rule in R2 for videos over a year old.

**Phase 6 — Optional nice-to-haves (later, only if wanted).**
A "This day, a year ago" module on Home. Public share links for a single album (signed URLs, one-off). A tiny downloadable `.zip` of an album. None of this is on the critical path.

---

## 7. What I'd push back on if it creeps in

Because you asked me to challenge complexity, here's what I'd actively argue against:

**Face recognition / auto-tagging.** Cool demo, but it never works as well as Apple Photos for a fraction of the effort, and it introduces privacy questions you don't want in a family app.

**Per-person accounts.** You said one shared password. Please keep it that way. Accounts mean password resets, invites, roles, and a forgotten-password email flow — a huge surface area for a family of five.

**Comments or reactions.** Families don't need another notification stream. If someone wants to react, they can say it over dinner.

**Native apps.** A good PWA saved to the home screen is indistinguishable from a native app for this use case, at 1% of the cost.

**Multiple albums per photo.** Tempting when you organise a big trip with sub-events, but it doubles the mental model complexity. One photo, one album, trust yourselves to make reasonable choices.

---

## 8. What's in the starter repo

A runnable Next.js 14 scaffold that demonstrates every screen in section 3 with real (stub) data, the password gate working, the nav bar polished, and the visual language locked in. It won't upload to R2 yet (that's phase 2), but you can:

- Run `npm install && npm run dev` and see the whole thing on `localhost:3000`
- Sign in with the password from `.env.local`
- Navigate Home → Years → Year → Album → Lightbox
- Create albums (stored in a local JSON file)
- See the upload screen, with a placeholder flow

See `hayley-app/README.md` for the setup steps.
