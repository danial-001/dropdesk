# DropDesk — Architecture

A Next.js app connects agency members and clients to a shared service layer. PostgreSQL stores tenant data and enforces review and link invariants. Originals and generated previews live in private object storage.

```mermaid
flowchart LR
  A[Agency] --> UI[Next.js]
  C[Client] --> UI
  C --> Q[Quarantine]
  UI --> S[Services and policies]
  S --> D[(PostgreSQL)]
  S --> Q
  S --> F[Private files and thumbnails]
```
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
- `StorageDelete` tracks private keys whose database references have been removed. The sweep retries storage deletions.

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

001 capability links and private storage · 002 version-pinned review · 003 direct-to-storage uploads with quarantine and finalize · 004 JWT sessions and per-workspace tenancy · 005 signature-based metadata and safe previews · 006 live-demo limits and retention sweep.

## Implementation notes

- Issue, finalize, review, link lifecycle and request status changes serialize on the workspace row. Finalize also locks the slot and reevaluates access, available quota and the real file before recording a version.
- Local uploads use a short-lived HMAC signed PUT target. Private Blob client tokens are scoped to one key and cannot overwrite it. An already-issued Blob token can still write its quarantine object until its ticket expires. Finalize checks the capability again before it can record that upload.
- Upload and logo state use compensating storage deletion for failed writes. Workspace deletion and retention queue their storage keys in the same transaction as the database changes. Failed deletes are retried by the sweep.
- Browser tests use production code. They expire a single test-owned link directly in disposable local Postgres because the test clock header remains disabled in production builds.
