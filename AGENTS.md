# AGENTS.md — DropDesk

Project folder 04 of the 50 Projects Challenge; the **third project posted (03/50)**. Shared rules: `../00-hub/conventions.md`. Coding agents (Codex, Claude Code) read this file first, every session. The full brief is `CODEX_PROMPT.md`; the build history is `docs/build-log.md`.

## What this is

A file-collection portal for small creative agencies. The agency lists the exact files it needs from a client (one **slot** per file), shares one private, expiring link, and reviews each upload: accept it or send it back with a note. The client needs no account; the page wears the client's brand.

Headline engineering decision (ADR 001): **a client link is a scoped capability.** It can only put files into the empty or returned slots of its own request, it stops working the moment it expires or is revoked, every file is checked by its bytes before it counts, and stored files are private. Second decision (ADR 002): **you can only accept the exact version you reviewed** (version-pinned review, enforced by a conditional update and database constraints).

## Commands

```bash
npm install
npm run db:up            # docker compose up -d --wait postgres (host port 5434)
npm run db:migrate       # prisma migrate dev && prisma generate
npm run db:seed          # templates only; never people
npm run dev              # http://localhost:3000
npm test                 # Vitest unit tests (no DB)
npm run test:int         # Vitest integration tests against real Postgres (TEST_DATABASE_URL)
npm run test:e2e         # Playwright (Chromium + WebKit locally, 2 workers; Firefox in CI only); BASE_URL=<url> for a deployment
npm run lint
npm run typecheck
npm run build
npm run storage:sweep    # deletes stale quarantine uploads and expired demo files
```

## Rules

- Layering: `app -> server/services -> domain`. Only `src/server/services` writes to the database or storage. Components and Server Actions never import Prisma or the storage SDK.
- Every service takes an `actor` (a signed-in member, or a validated share-link capability) and checks a policy first. Hiding a button is not authorization.
- Tenant isolation: every query is scoped by `workspaceId`. Another workspace's resource returns `NOT_FOUND`, never `FORBIDDEN`.
- Share-link tokens: 256-bit random, stored as a SHA-256 hash for lookup plus AES-256-GCM ciphertext (key `LINK_TOKEN_KEY`) so the owner can copy it again. Never log or store a raw token anywhere else.
- Files: every request slot accepts arbitrary formats within its size limit. Inspect **magic bytes** for metadata and safe, optional raster previews. Originals are private and only ever served as `Content-Disposition: attachment` with `X-Content-Type-Options: nosniff`. Never render an uploaded SVG, PDF or HTML inline. Brand logos must support safe rasterization.
- Review actions carry the `versionId` the reviewer saw. Accept and Request changes are conditional updates; zero rows updated means `STALE_VERSION`, never a silent success.
- Never weaken the SQL constraints or triggers (slot-state CHECKs, append-only `FileVersion` and `Activity`, one active link per request). If a test fails because of them, the code is wrong.
- Never use `prisma db push`. Constraints and triggers live in hand-written migration SQL.
- Validate every input with zod. Parse env in `src/lib/env.ts` and fail fast.
- No fictional people or seeded accounts. The seed creates templates ("Brand kits") only. Sample people appear only in tests and the demo video, created through the real UI.
- UI: follow `docs/03-design.md` and `brand/dropdesk-product-identity.webp`. Light theme only. Keyboard path, visible focus, reduced motion, AA contrast.
- Never log passwords, tokens, cookies, emails or file contents.
- Windows PC: set `NODE_OPTIONS=--use-system-ca` for any Node/npm network call; Git uses `http.sslBackend schannel`; write files as UTF-8 **without BOM**; run local e2e with 2 workers; Playwright Firefox crashes locally, so run it in CI only.
- Commits: conventional prefixes (`feat:`, `fix:`, `test:`, `docs:`, `chore:`, `refactor:`), one logical change each, `main` always builds. Append each phase to `docs/build-log.md`.
