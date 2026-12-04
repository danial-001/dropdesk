# DropDesk build log

## Phase 1 — Specs and scaffold — 2026-12-03

- Decisions/assumptions — The supplied brief is the approved definition. The product identity board controls visuals. The detailed workflow permits a client to replace an uploaded file before review, which is needed for ADR 002. Accepted slots stay locked. The agency summary shows four disjoint state counts and counts every non-missing slot as received. The prescribed app URL and private Blob storage govern hosted production.
- Versions verified — Local Node 24.16.0, npm 11.13.0 and Docker 29.3.1. Next.js 16.5.0 and React 19.3.1.
- [Vercel client uploads](https://vercel.com/docs/vercel-blob/client-upload) confirms browser uploads to private Blob through an authorized token exchange, and documents that completed callbacks cannot reach localhost. The explicit finalize endpoint is the source of truth. [Private storage](https://vercel.com/docs/vercel-blob/private-storage) documents authenticated reads through the SDK and the private-only store URL. [SDK reference](https://vercel.com/docs/vercel-blob/using-blob-sdk) documents authenticated deletion.
- [Vercel function limits](https://vercel.com/docs/functions/limitations) lists a 4.5 MB request limit and up to 300 seconds with Fluid compute on Hobby. [Cron limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) permit one run per day on Hobby with hourly scheduling precision.
- Next.js [Proxy](https://nextjs.org/docs/app/getting-started/proxy), [cookies](https://nextjs.org/docs/app/api-reference/functions/cookies), [Server Actions](https://nextjs.org/docs/app/getting-started/mutating-data), [caching](https://nextjs.org/docs/app/guides/caching-without-cache-components) and [CSP](https://nextjs.org/docs/app/guides/content-security-policy) document proxy request headers, async cookie reads, mutation boundaries, dynamic rendering and per-request nonces.
- [Prisma 7 PostgreSQL setup](https://www.prisma.io/docs/v7/prisma-orm/add-to-existing-project/postgresql) documents the generated TypeScript client and pg adapter. [Upgrade guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7) documents config-based migration diff. LoanShelf verified that the driver adapter carries PostgreSQL SQLSTATE in the nested cause. DropDesk will verify its own mapping against a live database.
- [sharp input](https://sharp.pixelplumbing.com/api-constructor/) and [output](https://sharp.pixelplumbing.com/api-output/#heif) document SVG rasterization, limits and the optional HEIF codec support. Previewing HEIC is conditional on an actual decode.

- Done — Product, architecture and design specs, six proposed ADRs, brand assets and Next.js/Tailwind scaffold.
- Tests — Lint, strict TypeScript and production build passed. The development route returned HTTP 200 with the wordmark and three font preloads. Docker reported Postgres 17.11 healthy on port 5434. Eleven text contrast pairs passed at 5.52:1 or higher. Vitest suites start in Phase 2.
- Problems — Next.js 16.5 introduced a second agent-file switch, so the first development launch appended text to AGENTS.md. Restored the original bytes, verified SHA-256 and disabled both agent-file writers.
- Brand samples — Compression and lighting make pixel values vary. The board's printed swatch values take priority for the four named swatches. SVG rendered successfully on sharp 0.35.6. The installed Windows binary exposes AVIF as the HEIF-family file suffix, so HEIC decoding still needs a real fixture check.
- Commit — chore: scaffold DropDesk and capture product decisions

## Phase 2 — Data model and invariants — 2026-12-03

- Done — Prisma data model, initial migration with PostgreSQL constraints and triggers, and pure domain functions for slots, expiry, branding, filenames and limits. The seed creates three templates and 18 template slots. A database query confirmed zero accounts after seeding.
- Tests — Lint and TypeScript passed. 16 unit tests and eight real Postgres tests passed. The migration deployed to the app and test databases. Prisma migrate diff returned an empty migration with the hand-written SQL applied.
- Decisions/assumptions — SQL also checks the slot size on templates and requires exactly one authorizing actor per pending upload. Integration tests target a separate _test database and remove only their own fixture rows.
- Versions verified — Prisma CLI, client and pg adapter 7.10.1. Real Prisma ORM and raw-query failures verified SQLSTATE 23514, 23505, P0001 and 23503 through the adapter cause.
- Commit — feat: enforce DropDesk data invariants in PostgreSQL

## Phase 3 — Auth, tenancy and links — 2026-12-03

- Done — Owner sign-up and workspace creation, Argon2id sign-in with transactional throttling, pinned JWT verification, tenant policy table, scoped request and template services, and share-link create, copy, extend, revoke and resolution.
- Tests — Lint and TypeScript passed. 18 unit tests and 23 real Postgres tests passed. Another workspace's resources return NOT_FOUND for request and share-link operations. File and download boundaries are added in Phase 4.
- Problems — Prisma's nested Slot create needed an explicit UUID with the composite version relationships. Argon2id uses the installed library's default because its ambient const enum cannot be used with isolated modules.
- Runtime dependencies — @node-rs/argon2 provides native Argon2id password hashing. jose signs and verifies algorithm-, issuer- and audience-pinned JWTs.
- Commit — feat: scope agency access and client share links

## Phase 4 — Private storage, uploads and review — 2026-12-03

- Done — Real disk storage and private Blob adapter, scoped quarantine tickets, byte inspection, raster previews, transactional finalize and review, authorized file and ZIP streams, activity, quota accounting, workspace purge and retention. The fixture script generates fictitious Café Lumen logos, images, archives and PDFs.
- Tests — Lint and TypeScript passed. 38 unit tests and 33 integration tests passed. The private Blob contract was skipped because no Blob token was configured. Prisma reports an empty schema diff after applying the accounting migration.
- Decisions/assumptions — Originals, thumbnails and logo rasters count toward quota. Workspace deletion schedules storage keys in the same database transaction. The synchronous cleanup drains those keys, and the daily sweep retries failed storage deletions. A private Blob token issued just before a revoke can still write its one quarantine object until its own expiry. Finalize rechecks the link under the same workspace lock as revoke and refuses to count the upload.
- Problems — Postgres required workspace purge to clear slot pointers and delete activity and version rows before the cascade deletes links. The purge uses the existing transaction-local setting and leaves all constraints active.
- Runtime dependencies — @vercel/blob uses private Blob. saxes parses SVG and Office manifests. yauzl reads ZIP metadata and one bounded Office manifest. yazl streams accepted files using lazy reads.
- Commit — feat: validate private uploads and pin file review

## Phase 5 — Agency and client UI — 2026-12-03

- Done — Agency sign-up and all workspace screens, request and brand kit editor, link lifecycle controls, branded client file picker with bulk assignment, per-file progress and retry, review with version history and keyboard shortcuts, file downloads and activity. Proxy adds request IDs, a CSP nonce and capability-path cache, indexing and referrer rules.
- Tests — Lint, TypeScript, production build, 38 unit tests and 33 Postgres tests passed. The private Blob contract remained skipped. Scripted Chromium visual QA produced 76 images across 1440, 1024, 768, 390 and 360 px, with zero horizontal overflow after the fix. The fixture account was deleted at the end of the completed run.
- Visual comparison — Opened the 1440 px agency and client screenshots, the 1024 px review sheet, the 360 px agency and client layouts and the mobile rejection state. The navy rail, cream summary, lime selection and green client banner follow the identity board. Archive and PDF slots show type icons, consistent with the product scope. A returned slot shows its note and history until the replacement arrives.
- Problems — The visually hidden file picker inherited the global file input width and expanded the 390 px client viewport. Scoped its dimensions and position, then captured all requested widths. Disabled Next request logging so capability URLs stay out of application logs. The local adapter no longer makes the production build trace the workspace.
- Runtime dependencies — lucide-react supplies outline icons. Radix supplies menu, dialog, tab, toggle, tooltip and toast primitives.
- Commit — feat: build the agency workspace and client upload portal

## Phase 6 — Browser suites and CI — 2026-12-03

- Done — Playwright journeys against the production build on port 3100, Chromium and WebKit locally with two workers, Firefox added in CI, and a separate hosted smoke suite. The GitHub Actions check and browser jobs use Postgres 17 and apply migrations to disposable databases.
- Tests — Lint, typecheck, production build, 38 unit tests and 33 Postgres tests passed. All 12 local browser/project combinations passed across the full run and targeted reruns. The final page-wide axe rerun passed in both Chromium and WebKit with zero serious or critical findings.
- Problems — Limited free memory on Windows stretched browser actions and Postgres connection waits. Reduced Next's Windows build workers from 11 to two, reused the process pool, removed read-only transactions on request and thumbnail reads and stopped locking the throttle bucket on successful link lookups. Playwright keeps two workers and uses more time for Windows operations. Authenticated request loading moved below the overview route so a foreign request can return an HTTP 404 before streaming.
- Accessibility — The wordmark now has an image role. The avatar and brand kit links include their visible labels in their names. The file title is the review button and the file metadata and status describe it.
- Decisions/assumptions — The hosted build ignores the test clock headers. The production-build expiry test backdates its own fixture link in local Postgres. Browser traces, video and generic failure page snapshots are disabled to avoid recording tokens or form inputs.
- Commit — test: cover production browser journeys and wire CI

## Phase 7 — QA, README and self-review — 2026-12-04

- Done — Added the README and coverage matrix, updated the architecture, and marked the six ADRs Accepted. Reviewed tenant checks, session and link handling, upload validation, storage compensation, download headers and dependency scope.
- Changes from review — The agency can still see its last note after the client replaces a file. The archived note stays in append-only activity and the new client version clears the active note. Agency markup now receives a Boolean for logo presence. The request activity read verifies scope, and the temporary upload sweep measures age from creation.
- Tests — Lint, strict TypeScript and production build passed. 38 unit tests and 35 real Postgres or disk storage tests passed. All 12 Chromium and WebKit cases passed together on the production build in 3.2 minutes. Axe returned zero serious or critical findings. An earlier Prisma schema-engine setup failure cleared on retry.
- Decisions/assumptions — HEIC files can be stored by signature, and a WebP preview is generated only when the installed sharp decoder can read the file. Hosted Blob and physical phone checks remain pending.
- Runtime dependencies — Next.js and React provide routes, server rendering and interactive forms. Zod validates boundaries. Prisma, adapter-pg and pg connect to PostgreSQL, and dotenv loads the local CLI environment. sharp rasterizes previews and brand artwork. File, auth and UI dependencies are documented in Phases 3–5.
- Commit — fix: preserve review history and document DropDesk QA

## Phase 8 — Private GitHub repository — 2026-12-04

- Done — Created the private repository, pushed main and added the six project topics. The branch tracks origin/main. [DropDesk repository](https://github.com/danial-001/dropdesk)
- CI — GitHub Actions runs lint, TypeScript, unit and Postgres integration checks, a production build and browser journeys. The first push tested application commit e1dcdd3. [CI run](https://github.com/danial-001/dropdesk/actions/runs/47200932592)
- Commit — docs: record private repository and deployment handover

## Phase 9 — Production deployment — 2026-12-04

- Setup — Provisioned a Neon database in AWS Singapore and private Vercel Blob in Singapore. Danial approved the provisioned PostgreSQL 18 database. Docker and CI continue on PostgreSQL 17. Applied both migrations in 19.4 seconds, seeded the three templates in 4.3 seconds, and checked schema drift in 5.5 seconds. The schema diff was empty.
- Deployment — Created the DropDesk project in Vercel, configured the Singapore region and daily sweep, and attached the production domain to the project. The health check reported a reachable database. The authenticated sweep returned HTTP 200. [DropDesk production](https://dropdesk-danialwajahat.vercel.app)
- Browser smoke — The first run reached the client portal and passed the headers and axe assertions, then stalled on the private Blob upload. The SDK sends browser upload requests to Vercel’s Blob API endpoint. The fix allows that endpoint in the connection policy and updates the smoke test to inspect the upload response. Verified that the failed run’s workspace, user and storage objects were removed.
- Checks — The fix passed lint, typecheck, a local production build, 38 unit tests, 35 integration tests and the GitHub browser jobs. The private Blob storage contract passed separately using the connected store. [GitHub Actions run](https://github.com/danial-001/dropdesk/actions/runs/47212505367)
- Source deployment — Vercel rejected the Git-attributed CLI deployment with `TEAM_ACCESS_REQUIRED`. The signed-in project owner deployed a clean source snapshot through the Vercel CLI. Automatic Git deployment still requires a provider connection.
- Local production credentials — Kept in the ignored `.data/production-cli.env` for explicit CLI use. This keeps Next.js local production builds on their regular local environment.
- Commits — chore: configure DropDesk production deployment, chore: exclude local data and launch media from deployments, fix: allow the private Blob upload endpoint in the browser

## Phase 10 — Launch pack prepared — 2026-12-04

- Done — Recorded separate 16:9 and 4:5 tours in Chromium against the local production build. The wide cut uses side-by-side agency and client panes. The portrait cut stacks the panes. Both show the exact-version review conflict, the closed link and a listing read from the real ten-file ZIP. Each recording used a workspace created through sign-up. Verified zero demo workspaces remained.
- Media — Both tours run 84 seconds at 60 fps. The wide video is 1920 × 1080 and the mobile video is 1080 × 1350. Inspected 84 frames per video, including the masked link, the returned file, the review conflict and the archive listing. The recorded sign-up uses example.com. The two photos in the demo archives are credited in the fixture folder.
- Cover — Exported three Glow headline candidates in CoverLab. At Danial’s request, generated a new product-led composition in ChatGPT ImageGen and used the original agency and client screenshots in its two frames. Checked the 1920 × 1080 and 3840 × 2160 exports. Saved the agency and client screenshots, LinkedIn draft and attach instructions in the [launch pack](launch/README.md).
- Verification — Re-recorded the tours after the layout and upload changes. The file-policy scene shows a file exceeding its slot limit and a successful replacement upload.

## Follow-up — Layout and upload reliability — 2026-12-04

- Layout — Replaced the full-height auth split with inset panels, softened the workspace navigation and removed the repeated vertical separators from request progress. Spaced the forms and client rows and added short transitions that respect reduced motion.
- Slot uploads — Every file format now works within the slot’s configured size limit. The server validates the actual byte count and quota before storing the original as a private attachment. File signatures drive optional raster previews. The additive migration introduced generic metadata for unrecognized formats. Production template seeding and schema comparison passed.
- Live defects — The browser’s connection policy blocked Vercel Blob. The first fixed build accepted a small file, then a 9 MB multipart upload exposed a second issue. Blob delivered a Brotli-compressed response without its original content length. The adapter now requests identity encoding and falls back to Blob metadata when the response lacks an original length.
- Local checks — 38 unit tests, 37 integration tests, 12 Chromium and WebKit cases, lint, TypeScript and a production build passed. The integration run included the private Blob contract for a 9 MB compressible object. Regenerated the QA images at five widths.
- Hosted checks — Release `4061905` passed the 87.4-second Chromium smoke. It accepted TXT and a 9 MB multipart BIN, rejected a file above the 10 MB slot limit, verified private URLs and attachment headers, downloaded the accepted ZIP, revoked the capability, deleted the test workspace and checked health and cron. Twelve additional Chromium and WebKit layout and reduced-motion checks passed across home, sign-in and sign-up at desktop and phone widths. [Live app](https://dropdesk-danialwajahat.vercel.app)

## Follow-up — Unified home and compact workspace — 2026-12-04

- Unified sign-in and account creation on the public home page. The desktop hero uses an original ImageGen studio photograph, and the photo becomes a shallow band on phones. Existing auth links redirect to the matching home view.
- Tightened the typography, sidebar, forms and review screens. Replaced repeated boxes with horizontal separators in workspace lists and the client portal. Added client logo thumbnails to Requests through the existing authenticated logo route.
- Added a workspace replacement service that keeps the existing owner's user record when recreating their workspace. An integration test verifies the old link closes, the other tenant remains accessible and the original credentials and session open the new workspace.
- Verified the image split and mobile stacking at 1440, 760 and 360 px and checked both auth views with axe. The production smoke now checks image loading and the two home views as well as the upload journey.

## Follow-up — Full-image review previews — 2026-12-04

- Bounded the request card and review images to their frames so the full artwork stays visible. Added an expandable review preview and an explicit download fallback for files without a raster preview.
- Increased the raster size for new file previews to 960 px. Verified existing thumbnails remain compatible and added browser coverage for frame bounds, opening and closing the preview and the phone review drawer.

## Handover

- Source — Private repository on main. [DropDesk](https://github.com/danial-001/dropdesk)
- CI — Latest run and status on the workflow page. [GitHub Actions](https://github.com/danial-001/dropdesk/actions/workflows/ci.yml)
- Local setup — Set NODE_OPTIONS to --use-system-ca on Windows, then follow the README to prepare .env. Run npm install, npm run db:up, npm run db:migrate, npm run db:seed and npm run dev.
- Verification — The final local run passed 38 unit tests, 35 integration tests and 12 browser cases. The hosted Blob contract remained skipped.
- Production — The redeployed app passed the hosted upload journey. The Vercel project uses CLI source deployments until a Git link is available.
- Launch files — The [launch pack](launch/README.md) contains the LinkedIn draft, cover and demo assets.
- Unverified — Physical phone upload and screen reader behavior.
- Possible v1.1 work — Email delivery and team invitations remain outside the v1 scope.
