# Codex build prompt — DropDesk (folder 04, posted as 03/50)

Paste everything below the line into Codex (strongest available model, reasoning **high**), with the working directory set to `D:\LinkedIn Projects\04-dropdesk`. Codex works through ten phases and stops at the gates marked **STOP**. If a session ends early, start a new one with: *"Read AGENTS.md, CODEX_PROMPT.md and docs/build-log.md, then continue from the last completed phase."*

Before Phase 9 (deployment), Danial does the steps in Phase 9.0. Everything else is autonomous.

---

You are the lead engineer building **DropDesk**, the third project published in Danial Wajahat's "50 Projects Challenge" on LinkedIn (one shipped product per post). The two published before it are CoverLab (`../50-coverlab`) and LoanShelf (`../03-loanshelf`). This brief contains the approved product, architecture, design and launch plan. Build it exactly as specified: production-quality code, honest documentation, real tests, a live deployment and a professional demo video. Do not redesign it and do not add features outside the v1 table.

## 0. Read first (in this order)

1. `AGENTS.md` (rules and commands; follow them at all times).
2. This file, completely, before writing any code.
3. `brand/dropdesk-product-identity.webp`: **the approved visual identity and the target look of the app.** Open the image and study it. The screens you build must be recognisably this product. (`brand/superseded-v0-tangerine/` is an older rejected direction: ignore its colours, but its logo construction notes and voice examples still apply.)
4. `../00-hub/conventions.md` (repo layout, commit style, honesty rules) and `../00-hub/templates/` (doc templates).
5. `../03-loanshelf/`: the previous project. Use it as the **reference for engineering hygiene**: `AGENTS.md`, `docs/` structure, `docs/04-qa.md`, ADR format, `.github/workflows/ci.yml`, Playwright setup, `src/lib/env.ts`, JWT auth (ADR 010), Prisma 7 driver-adapter setup and its SQLSTATE mapping (`docs/build-log.md` phase 2), `scripts/demo-video.mjs`, `scripts/video-cover.mjs`, `docs/launch/`. Reuse proven patterns; **do not reuse its UI, colours or copy**.

If documents disagree, this file wins over the hub docs, and the brand image wins on visuals. Record every conflict and assumption in `docs/build-log.md`. If something is truly ambiguous, choose the simplest option that satisfies this brief, log it, and continue.

### Lessons from the previous two projects (do not repeat these mistakes)

- Danial **rejected** a UI that looked like generic AI-generated SaaS (slogan headlines, monospace eyebrows, "01/02/03" step rows, thin-bordered cards, mint pills, repeated stock photos). Match the brand image instead: calm, specific, product-first.
- Danial **rejected** seeded fictional people, "sign in as demo user" buttons and daily demo resets. Real sign-up only. Sample people appear only in tests and the video, created through the real UI.
- Codex lost a whole phase last time because interactive browser control was unavailable. **Do all visual QA with Playwright scripts** that write screenshots to `docs/qa/screens/`, then open those PNGs and inspect them yourself. Never block on a GUI browser.
- Vercel blocked CLI deploys whose last commit author was not on the Vercel team. Set the repo's git author to Danial's GitHub noreply address before the first commit (section 2).
- PowerShell wrote a UTF-8 BOM into `package.json` and broke Turbopack. Write files without BOM.
- Next.js 16 can append "agent rules" to `AGENTS.md`. Disable that and keep `AGENTS.md` exactly as provided.
- Prisma 7 reports Postgres errors through the driver adapter (`meta.driverAdapterError.cause.originalCode`); do not guess, verify against the installed version (LoanShelf build log, phase 2).

## 1. The product (approved definition, becomes `docs/01-product.md`)

**One-line pitch.** DropDesk lets a small creative agency ask a client for every file a project needs, once, through one private link, and see at a glance what is still missing.

**Target user.** Isabel runs a three-person brand studio. Every new client means chasing a logo, fonts, a signed contract and photos over email and WhatsApp for two weeks, then finding out the "logo" is a 200 px JPEG from a website.

**Client user.** John at Café Lumen. No account, on his phone or laptop, wants to know exactly what to send and whether it was right.

**Tagline on the brand board:** "Every file. One clear place." / "A calmer handoff for creative teams." / "Collect / Review / Deliver".

### Primary workflow

1. Isabel signs up (email + password); this creates her workspace (e.g. "Lumen Studio").
2. She creates a request ("Brand kit for Café Lumen") from a template or from scratch: client name, contact name, due date, a short message, the client's brand colour and logo, and a list of **slots**. Each slot is one named file with an allowed file type, a size limit and a hint ("Primary logo · SVG or PDF · vector").
3. She presses **Share request** and gets one private link with an expiry (default 7 days, 1 to 30). She copies it and sends it herself (no email sending in v1).
4. John opens the link: a page in Café Lumen's colours with "powered by dropdesk" small in the corner. He sees each slot, its hint and its state, and uploads files (drop or choose; several at once; progress per file).
5. Isabel sees "7 of 10 received" with a segmented progress bar and counts (missing, to review, accepted, needs changes). She opens a file in the side panel (preview, name, size, type, version history), then **Accept file** or **Request changes** with a note.
6. John sees the note on that slot and uploads a replacement. Accepted slots are locked for him.
7. When everything is accepted, Isabel downloads all accepted files as one ZIP with clean names (`cafe-lumen/primary-logo.svg`) and closes the request, which closes the link.

### The engineering decisions this project proves

**ADR 001: the link is a capability, and files are private.** A reviewer can check in a minute that:
- a link can only list and upload to the slots of its own request, and only to slots that are MISSING, NEEDS_CHANGES or UPLOADED (replace before review). ACCEPTED slots are locked;
- a link stops working everywhere (page, upload token, finalize, thumbnails) the moment it expires, is revoked, or the request is closed;
- a file renamed to look like something else (a PNG renamed `contract.pdf`, an `.exe` renamed `logo.png`) is rejected by its bytes with a friendly message;
- stored files are never public: originals are downloaded only through an authorized route, as attachments.

**ADR 002: you can only accept the exact version you reviewed.** If the client replaces a file while the agency is looking at the old one, pressing Accept does **not** accept the new, unseen file. The database refuses (a conditional update pinned to `versionId`), and the panel says: "John replaced this file a few seconds ago. Review version 2 before accepting." This is the race the demo video shows live, the way LoanShelf showed its booking race.

### v1 scope

| # | Feature | Notes |
|---|---|---|
| F1 | Sign up / sign in / sign out | Email + password, argon2id, JWT in HttpOnly cookie (LoanShelf ADR 010 pattern). Sign-up creates the user, a workspace and an OWNER membership in one transaction. Login throttling: 5 failures / 15 min per email+IP. |
| F2 | Workspace settings | Name, logo (image), accent is fixed to DropDesk brand. **Delete workspace** (purges all files from storage and all rows; typed confirmation). |
| F3 | Overview | Counts (open requests, files to review, links expiring within 48 h), "needs your attention" list, recent activity. |
| F4 | Requests list | Cards/rows with client, progress bar, due date, link state; filter Open / Closed; search. |
| F5 | Create / edit request | Client name, contact name, due date, message, client brand colour (with automatic readable text colour, see design), client logo, slots (add, reorder by keyboard and drag, remove while empty). Start from a Brand kit template or blank. |
| F6 | Slots | Label, hint, kind (Logo/vector, Image, Document, Font, Archive), allowed types derived from kind (editable subset), max size (default per kind, cap 50 MB), required/optional. |
| F7 | Share link | Create, copy, extend, revoke, regenerate (old one dies). One active link per request (DB-enforced). Expiry 1–30 days. Shows "Link expires in 5 days". |
| F8 | Client upload page `/r/[token]` | Branded header, greeting ("Hi John, we need 3 more files"), slot list with states, hints, notes from the agency, multi-file upload with per-file progress, replace before review, mobile-first, "Secure link · files are stored privately · link open until 16 Dec", powered-by footer. Friendly closed/expired page. |
| F9 | Upload pipeline | Direct-to-storage upload into quarantine → finalize: auth re-check, size check, magic-byte sniff, SHA-256, thumbnail, move to final key, create `FileVersion`, update slot, write activity. All or nothing. |
| F10 | Request detail (agency) | Title, client, due date, the 10-segment progress bar and counts, tabs **All / Missing / To review / Accepted** (plus Needs changes count), grid and list views, slot cards exactly as in the brand image, "…" menu per slot. |
| F11 | Review side panel | Preview, filename, size, type, dimensions where known, version list, the agency's last note, **Request changes** (note required) and **Accept file**, both version-pinned. Keyboard: `A` accept, `C` request changes, `J`/`K` next/previous file, `Esc` close. |
| F12 | Downloads | Single file (authorized, attachment). **Download accepted files (ZIP)** streamed, with clean folder and file names. |
| F13 | Files page | Every file across the workspace's requests: search by name/slot/client, filter by state and kind, download. |
| F14 | Brand kits (templates) | Reusable slot lists. Seeded system templates: "Brand kit" (10 slots, as in the brand image), "Website launch", "Event photography". Workspaces can save a request's slots as their own template. |
| F15 | Activity and notifications | Append-only activity log per request (uploaded, replaced, accepted, changes requested, link created/revoked/expired, request closed). The header bell shows unread activity for the workspace. |
| F16 | Close / reopen request | Closing revokes the link. Reopening needs a new link. |
| F17 | Live-demo limits | Per workspace: 200 MB stored, 10 open requests; files of requests closed for 30+ days are deleted by the daily sweep. Shown plainly in Settings and the README. All limits come from env with these defaults. |
| F18 | API | `GET /api/health` (status, version, DB reachability). Nothing else public. |

### Not in v1 (write these in the product doc)

Team invites and roles beyond OWNER; sending email or SMS; client accounts; virus/malware scanning (stated as a limitation, with the mitigations we do have); previews of PDF pages and font glyph rendering (icons instead); comments threads (one note per review decision only); payments; custom domains; file editing; integrations (Drive, Dropbox); dark theme.

### Allowed file types (magic-byte allow-list)

| Kind | Types | Default max |
|---|---|---|
| Logo / vector | SVG (text sniff: XML root `<svg`, reject if it contains `<script`, `on*=` handlers, `javascript:`, `<foreignObject`, external `href`), PDF, EPS/AI (PDF-compatible header) | 10 MB |
| Image | PNG, JPEG, WebP, HEIC/HEIF (stored; thumbnail if sharp can decode it) | 25 MB |
| Document | PDF, DOCX, XLSX, PPTX (ZIP container with the right `[Content_Types].xml` part) | 25 MB |
| Font | WOFF2, WOFF, OTF, TTF | 10 MB |
| Archive | ZIP (stored only, **never extracted**) | 50 MB |

Reject everything else, including HTML, JS, executables (MZ, ELF, Mach-O), and anything whose bytes disagree with its slot. Messages follow the voice: "That file is a PNG image, not a PDF. This slot needs a PDF." / "That PDF is 31 MB. The limit is 25 MB. Try exporting it with smaller images."

## 2. Fixed technical decisions (do not change)

| Area | Decision |
|---|---|
| Framework | Next.js App Router (current stable), TypeScript strict, React Server Components with a few client components (uploader, review panel, slot editor, toasts). |
| Database | Postgres 17. Docker locally on host port **5434** (LoanShelf uses 5433). Neon in production, region **AWS Singapore (ap-southeast-1)**, pooled `DATABASE_URL` + direct `DIRECT_URL`. |
| ORM | Prisma 7 with the `pg` driver adapter, as in LoanShelf. Constraints and triggers in hand-written migration SQL. Verify with `prisma migrate diff` that Prisma never proposes dropping them. |
| Auth | HS256 JWT via `jose` in `dropdesk_token` cookie (HttpOnly, SameSite=Lax, Secure on HTTPS, 7 days); the DB reloads the user on every request. argon2id via `@node-rs/argon2`. |
| Share tokens | 32 random bytes, base64url. DB stores `tokenHash` (SHA-256, unique) and `tokenCiphertext` (AES-256-GCM with `LINK_TOKEN_KEY`, random IV) so "Copy link" works later. Lookup in constant time by hash. |
| Storage | `FileStorage` interface with two adapters: **Vercel Blob (private store)** in production, **local disk** (`.data/storage`, gitignored) in dev, tests and CI. Uploads go browser → storage directly (Vercel Functions cap request bodies at 4.5 MB), into `quarantine/{requestId}/{slotId}/{uuid}`, then a server finalize step promotes them to `files/{workspaceId}/{requestId}/{slotId}/v{n}-{uuid}`. The local adapter exposes an equivalent signed PUT route so the browser code path is identical. |
| Thumbnails | `sharp`: raster images and SVG (rasterized server-side, never served as SVG) → 480 px WebP stored privately next to the file, served through an authorized route. Other kinds get a type icon. |
| ZIP | Streamed (e.g. `archiver` or `client-zip`/`zip-stream`; justify the choice in the build log), from storage streams, never buffering whole files in memory. |
| UI | Tailwind CSS v4 mapped to CSS variables from section 4, Radix primitives (Dialog, DropdownMenu, Tabs, Toast, Tooltip, ToggleGroup), `lucide-react` icons (the brand image uses this outline style), `next/font` for Bricolage Grotesque, Figtree and JetBrains Mono. Light theme only. |
| Validation | zod at every boundary; env parsed in `src/lib/env.ts`. |
| Tests | Vitest unit (no DB), Vitest integration on real Postgres + local storage adapter, Playwright e2e. |
| Hosting | Vercel Hobby, region `sin1`, project `dropdesk`, production alias **`dropdesk-danialwajahat.vercel.app`**; one daily Vercel Cron for `/api/cron/sweep` (bearer `CRON_SECRET`). |
| Repo | GitHub `danial-001/dropdesk`, private until Phase 10. |

Look these up in the current official docs **before** coding them and record what you found (URL + summary) in the build log: Vercel Blob private storage (client uploads with `handleUpload`/`upload`, `access: 'private'`, reading private blobs server-side, delete, the `onUploadCompleted` callback not reaching localhost), Vercel Function body and duration limits on Hobby, Vercel Cron on Hobby, Next.js 16 Server Actions / `proxy` (formerly middleware) / `cookies()` / caching, Prisma 7 config and error shape, `sharp` SVG and HEIF support in the installed build. If private Blob client uploads are not available, stop and record it; fall back to server-side streamed upload in ≤ 4 MB chunks only after logging why.

## 3. Architecture (becomes `docs/02-architecture.md` + ADRs)

### Layers and folders

```
src/
  app/                    routes; (agency) group with sidebar layout; r/[token]/ client page; api/
  components/             UI only; no Prisma, no storage SDK
  server/
    services/             the only writers: auth, workspaces, requests, slots, links, uploads, review, files, templates, activity, sweep
    policies.ts           assertCan(actor, action, resource) as one table
    storage/              FileStorage interface, blob.ts, local.ts
    files/                sniff.ts (magic bytes), svg-safety.ts, thumbnails.ts, zip.ts, names.ts (slug + collision-safe names)
    db/                   prisma client, errors.ts (SQLSTATE → DomainError)
    crypto/               link tokens (generate, hash, encrypt, decrypt)
    log.ts                structured JSON logs with requestId; redacts secrets
  domain/                 pure: slot state machine, progress counts, expiry maths, colour contrast, limits
  lib/env.ts
prisma/ schema.prisma, migrations/, seed.ts (templates only)
e2e/ fixtures/cafe-lumen/ (generated sample files, see Phase 4)
scripts/ demo-video.mjs, video-cover.mjs, qa-screens.mjs, make-fixtures.mjs, sweep.ts, check-contrast.mjs
```

Actors: `{ kind: 'member', userId, workspaceId, role }` or `{ kind: 'link', linkId, requestId, workspaceId }`. A link actor is only ever constructed by `links.resolve(token)`, which checks hash, `revokedAt IS NULL`, `expiresAt > now()`, request status OPEN, and the per-IP lookup throttle.

### Data model

- `User` (id, email unique lower-cased, name, passwordHash, createdAt)
- `Workspace` (id, name, logoKey?, createdAt) · `Membership` (userId, workspaceId, role OWNER, unique pair)
- `Template` (id, workspaceId nullable = system, name, description) · `TemplateSlot` (templateId, position, label, hint, kind, allowedTypes[], maxBytes, required)
- `Request` (id, workspaceId, title, clientName, contactName, message, brandColor, clientLogoKey?, dueAt?, status OPEN|CLOSED, closedAt?, createdById, createdAt)
- `ShareLink` (id, requestId, tokenHash unique, tokenCiphertext, expiresAt, revokedAt?, createdById, createdAt, lastUsedAt?)
- `Slot` (id, requestId, position, label, hint, kind, allowedTypes[], maxBytes, required, state MISSING|UPLOADED|NEEDS_CHANGES|ACCEPTED, currentVersionId?, acceptedVersionId?, changeNote?, reviewedVersionId?, updatedAt)
- `FileVersion` (id, slotId, number, storageKey, thumbnailKey?, originalName, cleanName, detectedType, bytes, sha256, width?, height?, uploadedVia LINK|MEMBER, linkId?, createdAt); unique (slotId, number)
- `Activity` (id, workspaceId, requestId, slotId?, versionId?, type, actorUserId?, actorLinkId?, data jsonb, createdAt) · `ActivityRead` (userId, workspaceId, lastReadAt)
- `PendingUpload` (id, linkId or userId, slotId, quarantineKey unique, declaredName, declaredBytes, expiresAt, createdAt): the only way a quarantine key can be finalized
- `RateBucket` (key, windowStart, count) for login and link-lookup throttling

### Invariants enforced in SQL (hand-written migration)

- I1 `CHECK ((state = 'MISSING') = ("currentVersionId" IS NULL))`
- I2 `CHECK ((state = 'ACCEPTED') = ("acceptedVersionId" IS NOT NULL))` and `CHECK (state <> 'ACCEPTED' OR "acceptedVersionId" = "currentVersionId")`
- I3 `CHECK (state <> 'NEEDS_CHANGES' OR "changeNote" IS NOT NULL)`
- I4 partial unique index: one `ShareLink` per request `WHERE "revokedAt" IS NULL`
- I5 trigger: `INSERT` into `FileVersion` for a slot whose state is ACCEPTED raises; `UPDATE` of `FileVersion` raises; `DELETE` raises unless `current_setting('dropdesk.purge', true) = 'on'` (set only by the workspace/request purge and the retention sweep, with `SET LOCAL` in the same transaction)
- I6 `Activity` is append-only with the same purge exception
- I7 FK: `currentVersionId`/`acceptedVersionId` reference a `FileVersion` of **the same slot** (composite FK on `(id, slotId)`)
- I8 `CHECK ("maxBytes" BETWEEN 1 AND 52428800)`, `CHECK ("expiresAt" > "createdAt")`, brand colour format `^#[0-9A-F]{6}$`

### Key flows

- **Upload.** Client asks `POST /api/r/[token]/uploads` (or the member equivalent) with `{ slotId, name, bytes }` → service resolves the link, checks slot belongs to that request and is not ACCEPTED, checks declared size vs slot max and workspace quota, creates `PendingUpload` (15 min), returns a storage upload target restricted to that exact key, max size and content types. Browser uploads directly with progress. Then `POST …/uploads/{id}/finalize` → in one transaction: re-resolve the link (it may have been revoked meanwhile), lock the slot row `FOR UPDATE`, read the object's real size and first 64 KB from storage, sniff, SVG safety scan if SVG, hash, generate thumbnail, copy to the final key, insert `FileVersion` n+1, set slot `UPLOADED` with `currentVersionId`, clear `changeNote`, write `Activity`, delete `PendingUpload`. On any failure delete the quarantine object and return a friendly typed error. Storage side effects that cannot be in the DB transaction are compensated (delete the final object if the commit fails) and covered by a test.
- **Review.** `review.accept(actor, slotId, versionId)` runs `UPDATE "Slot" SET state='ACCEPTED', "acceptedVersionId"=$v, "reviewedVersionId"=$v WHERE id=$s AND "currentVersionId"=$v AND state IN ('UPLOADED')` → 0 rows: re-read and return `STALE_VERSION` (newer version exists) or `ALREADY_REVIEWED`. `review.requestChanges(actor, slotId, versionId, note)` is the same shape. Both write `Activity` in the same transaction.
- **Link lifecycle.** create (revokes the previous one in the same transaction), extend, revoke, regenerate; request close revokes. Every client route and every upload/finalize call re-resolves the link; there is no cached session for link holders.
- **Downloads.** `GET /api/files/[versionId]` (member, same workspace) streams the private object with `Content-Disposition: attachment; filename*=UTF-8''…`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`. Thumbnails: `GET /api/thumbs/[versionId]` for members, `GET /api/r/[token]/thumbs/[versionId]` for the link holder (own request only). ZIP: `GET /api/requests/[id]/accepted.zip`.
- **Sweep** (daily cron + `npm run storage:sweep`): delete quarantine objects and `PendingUpload` rows older than 1 hour, files of requests closed 30+ days ago (purge with the GUC), and mark expired links in activity once.

### Security checklist (each item gets a test or a documented manual check)

CSP with nonces; `frame-ancestors 'none'`; `Referrer-Policy: no-referrer` on `/r/*` (the token is in the path); `X-Robots-Tag: noindex` on `/r/*`; tokens never in logs (redact `/r/…` paths in the request logger); CSRF: Server Actions + SameSite cookies, and the link API requires a same-origin `Origin` header; filenames sanitized for storage keys and for `Content-Disposition`; ZIP entry names cannot contain `..` or absolute paths; brand colour and all text escaped; uploaded SVG never served as `image/svg+xml`; per-IP throttle on token lookups (e.g. 30 failed lookups / 10 min → 429); workspace quota checked at token issue **and** at finalize.

### ADRs to write

001 capability links and private storage · 002 version-pinned review · 003 direct-to-storage uploads with quarantine and finalize · 004 JWT sessions and per-workspace tenancy · 005 magic-byte allow-list and safe previews · 006 live-demo limits and retention sweep.

## 4. Design (becomes `docs/03-design.md`)

The target is the brand image. Reproduce its layout and feel; refine, never genericize.

### Tokens (sample exact values from the image with a script, then check contrast with `scripts/check-contrast.mjs`)

| Token | Value | Use |
|---|---|---|
| `--navy-900` | ≈ `#1B2847` | Page frame behind the app in marketing shots, sidebar background |
| `--navy-700` | `#324E90` | Primary buttons ("Share request"), links, active tab underline, focus ring |
| `--lime-400` | `#CFD661` | The drop in the logo, "desk" in the wordmark on dark, **Accept file** button (navy text on lime), progress segments, active nav marker. Never text on white. |
| `--sky-500` | `#53A2C7` | Secondary accent in illustrations and charts only |
| `--cream-50` | `#FBFDD8` | Soft highlight surfaces (selected slot background, hint boxes) |
| `--paper` | `#FFFFFF` / app canvas ≈ `#F7F7F2` | Cards on a warm off-white canvas |
| `--ink` | ≈ `#1F2A44` | Body text; muted ≈ `#5B6478` |
| State: Missing | grey dashed border, dotted-box icon, word "Missing" |
| State: Uploaded / To review | amber-orange upload-arrow icon, "Uploaded" |
| State: Accepted | green filled check, "Accepted" |
| State: Needs changes | red-pink circular-arrows icon, "Needs changes", slot border tinted |

Every state = colour + icon + word. Body text and state words must reach WCAG AA (4.5:1); icons and borders 3:1.

**Typography:** Bricolage Grotesque 700/800 for page titles, numbers and the wordmark (tight tracking); Figtree 400–700 for UI and body; JetBrains Mono for link codes, file sizes and file names in metadata. Type scale: 40/28/20/16/13.

**Logo:** the "drop over an open tray" mark (see the image and `brand/superseded-v0-tangerine/brand-board.html` for SVG construction: a drop above a U-shaped tray, 17/64 tile radius). Recolour: lime drop, white or navy tray; wordmark "drop" + "desk", lowercase Bricolage 800, "desk" in lime on navy and navy-700 on light backgrounds. Build `public/brand/` SVGs: mark, mark-on-tile, lockup light, lockup dark, favicon set, `apple-touch-icon`, Open Graph image 1200×630.

### Screens (all states: empty, loading skeleton, error, conflict)

- **Agency shell:** navy sidebar with logo, workspace switcher look (single workspace in v1, shows name + chevron menu with Settings and Sign out), nav Overview / Requests / Files / Brand kits with the active item on a lighter navy pill with a lime left marker, user avatar at the bottom. Top bar: breadcrumb (home › Requests / Café Lumen), "Search files…" field, avatar, bell with unread dot. Below 1024 px the sidebar becomes a drawer.
- **Request detail:** exactly the brand image: title + subtitle, "Share request ↗" navy button and "…" menu; a summary strip "7 of 10 received" + 10-segment bar + counts + "🔒 Link expires in 5 days"; tabs with counts; grid/list toggle; slot cards (thumbnail area, label, file name in small text, state row) and dashed empty cards for Missing slots; the selected card gets a lime-tinted border. Right side panel (≥ 1280 px, otherwise a sheet): title, file name, large preview, the note box, **Request changes** (outline) and **Accept file** (lime, full width), version list.
- **Client page `/r/[token]`:** header band in the client's brand colour with their logo and name ("Café Lumen"), "Upload your files", greeting with the remaining count, slot rows (type icon · label · hint · file name or **Upload** button in the brand colour · green check when accepted, note shown for Needs changes), footer "🔒 Secure link" and "powered by dropdesk". Mobile-first: one column at 360 px, large touch targets, upload works from the phone's file picker and camera roll.
- **Brand colour handling:** compute the readable text colour (white or navy) for the client's colour; if neither reaches 4.5:1, darken the colour for the header and tell the agency in the form ("We'll use a slightly darker green so text stays readable").
- **Overview, Requests list, Files, Brand kits, Settings, Sign in, Sign up, closed/expired link page, 404:** same system. Sign-in page uses the navy left panel with "Every file. One clear place." and the logo, form on the right.
- **Motion:** 150–200 ms ease-out; upload progress bars; slot card state change does a short check-mark draw. Respect `prefers-reduced-motion`.
- **Copy and voice:** friendly, specific, short, like a good project manager. No exclamation marks, no "Oops", no error codes in the UI.

### Responsive and accessibility

360 → 1440 px with no horizontal scroll. Drop zones are also real buttons with a file input. Upload progress announced through `aria-live`. Tabs, menus and dialogs via Radix. Visible focus ring (navy-700, 2 px, offset 2). Keyboard review shortcuts documented in a `?` dialog. Run axe on every page in e2e.

## 5. Environment (this Windows PC)

- Shell is Windows (PowerShell). Set `$env:NODE_OPTIONS='--use-system-ca'` for any Node/npm command that touches the network. Node 24, npm 11, Docker 29 installed. No `psql`: use `docker exec`.
- Git: `git config --global http.sslBackend schannel` is required on this PC. Before the first commit in this repo run `"C:\Program Files\GitHub CLI\gh.exe" api user --jq "\"\(.id)+\(.login)@users.noreply.github.com\""` and set that as `git config user.email` (and `user.name "Danial Wajahat"`) **in this repo only**, so Vercel accepts the deploys. Do not change global git identity.
- GitHub CLI: `"C:\Program Files\GitHub CLI\gh.exe"` (account `danial-001`). Vercel CLI 68 is installed globally (`vercel`). ffmpeg/ffprobe in `C:\Tools\ffmpeg\bin`.
- Playwright locally: 2 workers, Chromium + WebKit. Firefox runs in CI only.
- Never create accounts on any service. Never print or commit secrets. Production secrets live only in Vercel env and in the gitignored `.env.production.local`.

## 6. Build phases

At the end of **each** phase: run `npm run lint`, `npm run typecheck` and every test suite that exists so far (all green); commit with conventional messages (clean tree); append the phase to `docs/build-log.md` (format in section 10). Never start a phase while the previous one is red.

### Phase 1 — Specs and scaffold

- `git init -b main`; repo-local git identity as in section 5. `.gitignore`: `.env*` except `.env.example`, `node_modules`, `.next`, `.data`, `test-results`, `playwright-report`, `*.tsbuildinfo`, `.vercel`.
- Write `docs/01-product.md`, `docs/02-architecture.md`, `docs/03-design.md` from sections 1–4 (hub templates), ADR 001–006 as `Proposed`, `CLAUDE.md` (one line pointing to `AGENTS.md`), and `docs/build-log.md`.
- Scaffold Next.js (TS, App Router, `src/`, ESLint, Tailwind v4), Prettier, `docker-compose.yml` (postgres:17, port 5434, health check, named volume), `.env.example` with every variable and a comment each: `DATABASE_URL`, `DIRECT_URL`, `TEST_DATABASE_URL`, `JWT_SECRET`, `LINK_TOKEN_KEY` (32 bytes base64), `APP_URL`, `APP_VERSION`, `STORAGE_DRIVER` (`local`|`blob`), `BLOB_READ_WRITE_TOKEN`, `CRON_SECRET`, `RESET_SECRET` (local/test only), `WORKSPACE_QUOTA_MB=200`, `MAX_OPEN_REQUESTS=10`, `RETENTION_DAYS=30`, `DISPLAY_TIMEZONE=Asia/Karachi`.
- `src/lib/env.ts`, `src/server/log.ts`, npm scripts from `AGENTS.md` plus `db:reset`, `test:all`, `qa:screens`, `video:light`, `video:cover`.
- Brand assets in `public/brand/` (section 4) and fonts via `next/font`.
- **Checkpoint:** `npm run dev` serves a placeholder page with the real logo and fonts; `npm run db:up` works.

### Phase 2 — Data model and invariants

- Prisma schema for all entities; initial migration + hand-written SQL for I1–I8.
- `src/server/db/errors.ts` mapping SQLSTATEs (23514 check, 23505 unique on the active-link index, P0001 trigger raises, 23503 FK) to typed `DomainError`s, verified against the installed Prisma.
- Domain layer with unit tests: slot state machine (allowed transitions per actor), progress counts, expiry maths and "expires in N days" text in `DISPLAY_TIMEZONE`, contrast/readable-colour maths, name cleaning (`Café Lumen` → `cafe-lumen`, collision suffixes), limits.
- **Checkpoint:** integration tests prove I1–I8 directly in SQL, including: inserting a version into an ACCEPTED slot fails; updating a `FileVersion` fails; two concurrent "create link" transactions leave exactly one active link; a cross-slot `acceptedVersionId` is rejected.

### Phase 3 — Auth, tenancy, links

- Auth (F1) with tests: sign-up creates user + workspace + membership atomically; duplicate email; throttling; JWT rejection cases (expired, tampered, `alg: none`, wrong audience); deleted user's token stops working.
- `policies.ts` + `assertCan`; tenancy tests: a member of workspace B gets `NOT_FOUND` for every read and write on workspace A's requests, slots, files, thumbnails and ZIP (write this as a table-driven test over every service function).
- `crypto/` link tokens; `links` service (create/extend/revoke/regenerate/resolve) and the lookup throttle. Tests: revoked, expired, closed-request and unknown tokens all resolve to the same `LINK_CLOSED`/`NOT_FOUND` shape (no oracle); regenerate kills the old token; decrypt round-trip; the raw token is not present anywhere in the DB.

### Phase 4 — Storage, upload pipeline, review

- `FileStorage` interface + local adapter (signed, expiring PUT URL with HMAC over key, max size, expiry) + Blob adapter (private). Same contract tests run against local; Blob adapter has a contract test that runs only when `BLOB_READ_WRITE_TOKEN` is set.
- `files/sniff.ts` with a fixture per accepted and rejected type (generate fixtures with `scripts/make-fixtures.mjs`: real PNG/JPEG/WebP/PDF/SVG/WOFF2/ZIP/DOCX made by code; malicious SVGs with `<script>`, `onload=`, `<foreignObject>`, external refs; a PE header renamed `.png`; a PNG renamed `.pdf`; an HTML file; an oversized file made sparse/streamed).
- Upload and finalize services (section 3 flow), thumbnails, quota checks, review services (accept / request changes / version list), downloads, streamed ZIP, activity, sweep.
- **Integration tests (real Postgres + local storage), at minimum:**
  - a link uploads to its own request's slot; the same link cannot target a slot of another request (`NOT_FOUND`) nor an ACCEPTED slot (`SLOT_LOCKED`);
  - a link revoked **between** token issue and finalize cannot finalize; the quarantine object is deleted;
  - spoofed types are rejected by bytes and leave no `FileVersion`, no object and no activity;
  - each malicious SVG is rejected; a clean SVG gets a PNG/WebP thumbnail and is never stored or served as `image/svg+xml` from a thumbnail route;
  - **race:** reviewer loads v1, client finalizes v2, reviewer accepts v1 → `STALE_VERSION`, slot stays UPLOADED with v2; and 10 concurrent accepts/requests-changes on the same version → exactly one wins;
  - a forced failure after the storage copy but before commit leaves no rows and no final object (compensation works);
  - quota exceeded at finalize is rejected even if it passed at token issue;
  - ZIP contains exactly the accepted versions with clean, unique names and no path traversal;
  - deleting a workspace removes every row and every storage object for it, and nothing of another workspace;
  - the sweep removes stale quarantine objects and expired-retention files only.

### Phase 5 — UI

Build every screen and state from section 4, wired through thin Server Actions / route handlers (parse → actor → one service call → map `DomainError` to friendly copy → `revalidatePath`). Client uploader with multi-file queue, per-file progress, cancel, retry, and friendly errors. Review panel with keyboard shortcuts and the stale-version message with a "Show version 2" button. Proxy (formerly middleware): request id, security headers, CSP nonce, `/r/*` headers from section 3.

**Checkpoint (visual QA, scripted):** `scripts/qa-screens.mjs` signs up a sample agency through the UI, builds the Café Lumen request with the fixtures, uploads through the client link, and saves screenshots of every screen and state at 1440, 1024, 768, 390 and 360 px to `docs/qa/screens/`. **Open the screenshots and compare them with `brand/dropdesk-product-identity.webp` side by side.** Fix spacing, alignment, typography, overflow and contrast until the request page and the client page are a faithful match. Record what you compared and what you fixed.

### Phase 6 — End-to-end tests and CI

Playwright (local Chromium + WebKit, 2 workers; CI adds Firefox), against a production build on port 3100, `BASE_URL` overridable:
1. Agency signs up, creates a request from the Brand kit template, shares the link.
2. Client (separate context, no cookies) uploads three files, sees progress and states; a spoofed file shows the friendly type message.
3. Agency requests changes with a note; client sees the note and replaces the file; agency accepts.
4. **Race:** agency panel open on v1, client uploads v2, agency presses Accept → stale-version message, nothing accepted; then accepts v2.
5. Revoke the link while the client page is open → the next client action shows the closed page; an expired link (time-travel via a test-only clock header honoured only when `RESET_SECRET` is set and `NODE_ENV !== 'production'`) shows the closed page.
6. Tenancy: a second agency cannot open the first agency's request, file, thumbnail or ZIP URLs (404).
7. Keyboard-only review of a request (`J`, `K`, `A`, `C`).
8. Download accepted ZIP and verify its entries.
9. axe: no serious or critical violations on every page; `/api/health` shape.
10. Mobile viewport (390×844) client upload journey.

`.github/workflows/ci.yml` like LoanShelf's: **check** job (lint, typecheck, unit, integration with a `postgres:17` service, build) and **e2e** job (Postgres service, migrate, seed, build, start, Playwright with all three browsers, upload the report on failure).

### Phase 7 — QA docs, README, self-review

- `docs/04-qa.md`: coverage matrix mapping F1–F18 and I1–I8 and every security checklist item to the tests that prove them; manual checks with honest status (real phone upload = "not yet done" unless done); browsers; known issues.
- `README.md`: one-line pitch; the live link; hero screenshot; **"The decision"** (ADR 001 + 002 in plain words, the conditional-update SQL and the race test); feature list; architecture diagram (Mermaid) and data model; upload pipeline diagram; security notes; local setup step by step; env vars; test commands; deployment notes; **Limitations** (no malware scanning, no email, single-owner workspaces, demo limits and retention, Blob/Neon free-tier limits); credits (fonts, any photos with licences); note that sample businesses in screenshots and the video are fictional.
- Update architecture/ADRs to match the implementation; mark ADRs `Accepted`.
- Self-review pass over the whole diff: authorization on every action and route, tenancy, token handling, headers, error handling, dead code, dependency list (justify each runtime dependency in the build log). Fix and log.

### Phase 8 — GitHub (private)

`"C:\Program Files\GitHub CLI\gh.exe" repo create danial-001/dropdesk --private --source . --push --description "A file-collection portal: ask a client for every file once, through one private, expiring link."`. Add topics (`nextjs`, `postgresql`, `prisma`, `file-upload`, `typescript`, `vercel`). Watch CI with `gh run watch`; fix until green; log each fix.

### Phase 9 — Deploy to production

**9.0 Danial does these first (Codex checks each one and stops with a clear message if missing):**
1. Neon: create project `dropdesk` in AWS Singapore (Postgres 17). Put the pooled URL as `DATABASE_URL` and the direct URL as `DIRECT_URL` in `D:\LinkedIn Projects\04-dropdesk\.env.production.local` (gitignored).
2. Vercel CLI signed in: `vercel whoami` prints his account.
3. Vercel Blob: create a **private** Blob store named `dropdesk-files` in the Vercel dashboard (Storage → Create → Blob, region Singapore if offered) and connect it to the `dropdesk` project after Codex creates the project in step 9.1 (Codex will pause and ask at that point).
4. Reply "go" to start Phase 9.

**9.1 Codex:**
- `vercel link --yes --project dropdesk` (creates the project under Danial's account), set framework Next.js and region `sin1` in `vercel.json`, plus the daily cron `{"path":"/api/cron/sweep","schedule":"0 3 * * *"}`.
- Generate fresh secrets locally (`node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`) for `JWT_SECRET`, `LINK_TOKEN_KEY`, `CRON_SECRET`; add them and `DATABASE_URL`, `DIRECT_URL`, `APP_URL=https://dropdesk-danialwajahat.vercel.app`, `STORAGE_DRIVER=blob`, `DISPLAY_TIMEZONE`, limits, `APP_VERSION` with `vercel env add … production` (pipe values from stdin; never echo them). Do **not** set `RESET_SECRET` in production. Confirm `BLOB_READ_WRITE_TOKEN` exists after Danial connects the store.
- Run `npx prisma migrate deploy` against `DIRECT_URL` from this PC, then the template seed. Verify with `prisma migrate diff` that production matches the schema.
- `vercel deploy --prod`, then `vercel alias set <deployment-url> dropdesk-danialwajahat.vercel.app`. Connect the GitHub repo (`vercel git connect`) so future pushes to `main` deploy.
- **Production smoke test:** `BASE_URL=https://dropdesk-danialwajahat.vercel.app` run a dedicated `e2e/smoke.spec.ts` that signs up a throwaway agency (`smoke-<timestamp>@example.com`), creates a request, uploads a real file through the client link **into private Blob**, verifies the blob URL is not publicly readable (unauthenticated fetch of any storage URL the app ever exposes must fail), accepts, downloads the ZIP, revokes the link, checks security headers on `/` and `/r/*`, then **deletes the workspace** and verifies its files are gone. Also run the axe and health checks. Record results and timings in the build log. Test the cron route by calling it once with the bearer secret.
- Fix anything that fails, redeploy, re-run until green.

### Phase 10 — Launch pack (video, cover, screenshots, post), then make the repo public

See section 7 (video) and section 8 (post). After everything in the definition of done (section 9) is true: `gh repo edit danial-001/dropdesk --visibility public --accept-visibility-change-consequences`, add the live URL as the repo homepage, update `../00-hub/tracker.md` row 3 (stage `Shipped`, repo and demo links) and the evidence log, commit and push both repos. **STOP.** Do not post to LinkedIn; Danial posts.

## 7. Demo video (highest quality; `docs/launch/`)

Model it on `../03-loanshelf/scripts/demo-video.mjs` (read it fully): Playwright drives the **real app** on a **local production build** (never the live site, because staging resets data), Chrome's CDP screencast captures frames with timestamps, ffmpeg rebuilds exact timing at 60 fps, and the cursor and captions are overlays.

### Output specs

- `dropdesk-demo.mp4`: 1920×1080, 60 fps, H.264 High, `-crf 16 -preset slow -pix_fmt yuv420p -movflags +faststart`, silent (LinkedIn autoplays muted), **70–90 s**.
- Also `dropdesk-demo-4x5.mp4` (1080×1350) for the mobile feed: re-record with a 4:5 layout, not a crop. Same storyboard, captions re-flowed.
- Viewport 1600×900 at `deviceScaleFactor: 1.2` for crisp 1920×1080 text (verify the screencast honours it; otherwise record 1920×1080 at 1×). Hide scrollbars; disable the Next.js dev indicator; wait for fonts and images before every scene.
- Captions: Bricolage Grotesque 700, bottom-left on a navy-900 pill with a lime accent bar, max 9 words, on screen ≥ 2.2 s, fade 200 ms, never covering the action. Cursor: a clean macOS-style pointer with eased movement (cubic-bezier, 350–700 ms per move) and a subtle click ripple. Typing at a natural human speed (35–60 ms per character with slight jitter), speeded up in long fields.
- Pacing: no dead frames longer than 0.8 s; cut waiting (uploads, page loads) with ffmpeg; scene transitions as 150 ms cross-fades. Two-browser moments are composed **side by side** (two 960-wide panes, agency left, client right, thin navy divider, each pane labelled "Lumen Studio" / "Café Lumen's link").
- Sample content: generate a coherent fictional Café Lumen asset set with `scripts/make-fixtures.mjs` (vector logo and dark variant SVG, colour guide PDF, icon set SVG, brand guide PDF with a cover, signed-contract PDF). For photographs use only openly licensed images (Wikimedia Commons CC0/CC BY/CC BY-SA, Unsplash, Pexels), downloaded, resized, with sources and licences in `e2e/fixtures/cafe-lumen/CREDITS.md`. Never hot-link. Sample people: Isabel Moreno (agency), John Doe (Café Lumen), created through the real sign-up; emails on `example.com`.

### Storyboard (captions in quotes)

| # | Seconds | Caption | What happens |
|---|---|---|---|
| 0 | 0–3 | "DropDesk: ask for every file once" | Branded title card (navy, logo, lime drop animates into the tray), 03/50 small |
| 1 | 3–9 | "An agency signs up in seconds" | Isabel signs up, workspace "Lumen Studio" (typing fast-forwarded) |
| 2 | 9–19 | "Name every file you need, once" | New request from the Brand kit template: Café Lumen, colour green, client logo, 10 slots appear |
| 3 | 19–25 | "One private link. It expires." | Share request → 7 days → Copy link; "Link expires in 7 days" |
| 4 | 25–37 | "Your client sees their brand, not ours" | Split screen: John's page in Café Lumen green; he drops logo, colour guide, product photos; progress bars; agency side fills in live after refresh |
| 5 | 37–44 | "Files are checked by their bytes, not their names" | John tries `signed-contract.pdf` that is really a PNG → friendly message under the slot; then uploads the real PDF |
| 6 | 44–52 | "Review one file at a time" | Isabel opens the brand guide, Request changes: "Please include the monochrome logo." John sees the note |
| 7 | 52–63 | "Meanwhile, John replaces the logo…" / "…so Accept refuses the file you didn't see" | Split screen race: Isabel's panel shows logo v1; John uploads v2; Isabel presses Accept → stale-version message → "Show version 2" → Accept |
| 8 | 63–70 | "Revoke the link and it stops working at once" | Isabel revokes; John's next upload lands on the closed page |
| 9 | 70–78 | "Collect. Review. Deliver." | Everything accepted, 10 of 10; Download accepted files → ZIP opens showing clean names (render the ZIP listing as an overlay from the real archive) |
| 10 | 78–84 | End card | "A link can only fill its own slots. You can only accept what you reviewed." + live URL + github URL + "03/50" |

### Cover / thumbnail

Make `dropdesk-video-cover.png` (1920×1080, plus `@2x`) with **CoverLab** (`../50-coverlab`, live at https://coverlab-danialwajahat.vercel.app or run locally) the way `../03-loanshelf/scripts/video-cover.mjs` did: Glow headline template, label **03/50**, headline "Every file. One clear place." (or "A link that can only do one thing"), DropDesk colours via a brand kit (navy background, lime accent). Produce 2–3 candidates in `docs/launch/cover-options/` and pick the strongest. Also make `docs/launch/screenshot-request.png` and `screenshot-client.png` (1920×1080, clean data, cursor hidden) for a carousel or image post.

### Quality gate before you call the video done

Extract frames at 1 fps (`ffmpeg -vf fps=1`) into a temp folder and inspect them yourself: no loading spinners mid-caption, no cut-off text, no layout shift, no debug UI, no real emails, captions inside safe margins (≥ 64 px), every caption readable for its duration. Check with `ffprobe` that resolution, frame rate, duration and codec match. Record the check in the build log.

## 8. LinkedIn post draft (`docs/launch/linkedin-post.md`)

Follow the structure and tone of `../03-loanshelf/docs/launch/linkedin-post.md` exactly (it was posted and Danial liked it): plain words, no hype, no invented numbers, test counts only if true at the time of writing. Draft:

```
🚀 Project 03/50: DropDesk

Every agency knows the first two weeks of a project: chasing a logo, the fonts, a signed contract and some photos across email and WhatsApp, then finding out the "logo" is a tiny JPEG from a website. DropDesk asks for every file once, through one private link, and shows at a glance what's still missing.

What it does
• The agency lists the exact files it needs, each with a type and a size limit
• The client gets one private link in their own brand colours, no account needed
• Every upload is reviewed: accept it, or send it back with a note
• When everything is accepted, download it all as one tidy ZIP

Key engineering decision
A client link is a capability, not a login. It can only put files into the empty slots of its own request, it stops working the moment it expires or is revoked, and every file is checked by its bytes, not its name. Stored files are private. And you can only accept the exact version you reviewed: in the video, the client replaces the logo while it's open for review, and Accept refuses the file nobody looked at.

Built with Next.js, PostgreSQL and Prisma, with private Vercel Blob storage and direct-to-storage uploads. Covered by unit tests, integration tests on a real Postgres (including the review race and cross-workspace access), and end-to-end tests in Chromium, WebKit and Firefox.

🔗 Live: https://dropdesk-danialwajahat.vercel.app
💻 Source code: https://github.com/danial-001/dropdesk

#BuildInPublic #SoftwareEngineering #NextJS #PostgreSQL #WebDevelopment
```

Adjust only facts that changed during the build. Add `docs/launch/README.md` listing every file (as LoanShelf's does) with the exact attach instructions: upload `dropdesk-demo.mp4`, set `dropdesk-video-cover.png` as the thumbnail, audience Anyone; alternative: the 4:5 video for mobile reach.

## 9. Definition of done

- [ ] Every F1–F18 works in production; every I1–I8 and security item has a passing test or a recorded manual check.
- [ ] CI green on `main`; local unit, integration and e2e green; production smoke test green and its workspace deleted.
- [ ] The request page and client page match the brand image when compared side by side at 1440 px; no horizontal scroll at 360 px; axe clean.
- [ ] README, docs 01–04, ADRs `Accepted`, build log with handover.
- [ ] `docs/launch/`: 16:9 and 4:5 videos passing the quality gate, cover + options, screenshots, post draft, launch README.
- [ ] Repo public with homepage and topics; hub tracker updated. Nothing posted to LinkedIn.

## 10. `docs/build-log.md` format

Claude reviews this log afterwards. Keep it factual.

```markdown
## Phase N — <name> — <date>

- Done: <what was built>
- Commits: <short SHAs + messages>
- Tests: <suites run, counts, pass/fail>
- Decisions/assumptions: <anything not in the brief>
- Problems: <what broke, how it was fixed>
- Versions verified: <libs + doc pages consulted>
```

End with:

```markdown
## Handover

- Repo: <url>, CI: <status + run url>
- Live: <url>, smoke test: <result + date>
- How to run locally: <exact commands>
- Launch files: <list with durations/sizes>
- Known limitations and unfinished items: <honest list>
- Not tested: <e.g. upload from a physical iPhone>
- Suggestions for v1.1: <list>
```

## 11. Quality bar

- TypeScript strict; no `any` without a comment; no `@ts-ignore`.
- Small named functions; no business rules in components or actions.
- No mocked Prisma or mocked storage in tests that claim to prove an invariant or a security property (the local storage adapter is real I/O, not a mock).
- No feature outside the v1 table; ideas go under "Suggestions" in the build log.
- No invented metrics, users or claims anywhere. Fictional sample businesses are labelled as such.
- Accessibility and the brand match are part of "done", not polish.
- Minimal dependencies, each justified.

Start with Phase 1 now. Work autonomously through the phases and stop only at Phase 9.0 (waiting for Danial's "go"), at the Blob-connection pause in 9.1, at the end of Phase 10, or when something truly blocks you, such as a missing permission or a decision only Danial can make.
