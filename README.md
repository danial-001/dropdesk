# DropDesk

DropDesk lets creative agencies collect every file a project needs through one private, expiring link.

Project 03/50 in Danial Wajahat’s 50 Projects Challenge. Try [DropDesk](https://dropdesk-danialwajahat.vercel.app) or see the [launch pack](docs/launch/README.md) for both demo videos. Hosted verification is recorded in the [build log](docs/build-log.md).

![The DropDesk agency request with seven uploaded files and a review panel.](docs/qa/screens/1440/request-review.png)

## What it does

- Start from a Brand kit or build a request slot by slot. Give each slot a name and a size limit. Each slot accepts any file format.
- Share an account-free upload page in the client’s colours. Watch each upload progress independently and return a file with a note.
- Review the current file and its version history. Download accepted files in a ZIP with clean, unique names.
- Close or reopen requests, follow recent activity and manage workspace settings.

## The decision

A client link gives access to one request and its eligible upload slots. Expiry, revocation and request closure are checked on every client operation. Uploads land in quarantine, where DropDesk checks their actual byte count against the slot limit and workspace quota. Format detection determines whether the app can generate a preview. Originals remain private and use authorized attachment downloads.

The agency reviews a specific version. If the client replaces the file while the review is open, the acceptance write matches zero rows and the panel asks the agency to review the newer version.

```sql
UPDATE "Slot"
SET state = 'ACCEPTED',
    "acceptedVersionId" = $version,
    "reviewedVersionId" = $version
WHERE id = $slot
  AND "currentVersionId" = $version
  AND state = 'UPLOADED';
```

The update also checks workspace scope, and PostgreSQL binds the accepted and current versions to the same slot. The Postgres integration test and the two-browser Playwright race exercise this behavior.

## Architecture

```mermaid
flowchart LR
  Agency --> App[Next.js pages and actions]
  Client --> App
  Client --> Quarantine[Private quarantine]
  App --> Services[Services and policies]
  Services --> Postgres[(PostgreSQL)]
  Services --> Quarantine
  Services --> Files[Private originals and thumbnails]
```

A workspace owns requests, templates and activity. A request owns slots and share links. A pending upload binds an actor and a slot to one quarantine path. Each file version is immutable, and the slot points to its current and accepted versions. See the [architecture](docs/02-architecture.md) and [ADRs](docs/adr).

```mermaid
flowchart LR
  Declare[Declare slot, name and size] --> Ticket[Scoped storage ticket]
  Ticket --> Upload[Direct upload to quarantine]
  Upload --> Verify[Recheck access, size, type and quota]
  Verify --> Promote[Hash, generate preview and store privately]
  Promote --> Commit[Commit version, slot and activity]
  Verify --> Reject[Reject and clean up]
```

## Run locally

Install Node 24, npm and Docker with Compose. From the repository root in PowerShell:

```powershell
$env:NODE_OPTIONS = '--use-system-ca'
npm install
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Set `JWT_SECRET`, `LINK_TOKEN_KEY` and `CRON_SECRET` in `.env`. Generate each independently. This command fills blank development secret fields without printing their values.

```powershell
node -e "const fs=require('node:fs'), crypto=require('node:crypto'); const path='.env'; const value=fs.readFileSync(path,'utf8').replace(/^(JWT_SECRET|LINK_TOKEN_KEY|CRON_SECRET)=(?=\r?$)/gm, (_, key)=>key+'='+crypto.randomBytes(32).toString('base64')); fs.writeFileSync(path,value)"
npm run db:up
npm run db:migrate
npm run db:seed
npm run dev
```

Open [DropDesk locally](http://localhost:3000). Create an account to start an empty workspace. The seed installs the Brand kit, Website launch and Event photography templates.

### Environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Runtime PostgreSQL connection, pooled on Neon |
| `DIRECT_URL` | Direct PostgreSQL connection for migrations |
| `TEST_DATABASE_URL` | Separate integration database with a name ending in `_test` |
| `JWT_SECRET` | At least 32 characters for the session signing key |
| `LINK_TOKEN_KEY` | Exactly 32 random bytes encoded as standard base64 |
| `APP_URL` | Canonical origin used for links and upload-origin validation |
| `APP_VERSION` | Release string reported by the health endpoint |
| `STORAGE_DRIVER` | `local` for disk storage or `blob` for private Vercel Blob |
| `BLOB_READ_WRITE_TOKEN` | Read-write token for the private Blob store |
| `CRON_SECRET` | Bearer secret for the retention job |
| `RESET_SECRET` | Optional test clock secret for non-production builds |
| `WORKSPACE_QUOTA_MB` | Stored files per workspace, default 200 MB |
| `MAX_OPEN_REQUESTS` | Concurrent open requests, default 10 |
| `RETENTION_DAYS` | Retention after request closure, default 30 days |
| `DISPLAY_TIMEZONE` | Local date labels, default `Asia/Karachi` |

### Verify

```powershell
npm run lint
npm run typecheck
npm test
npm run test:int
npx playwright install chromium webkit
npm run test:e2e
npm run build
```

Playwright runs a production build on port 3100. Set `BASE_URL` to target a running deployment. CI includes Firefox. See [QA coverage](docs/04-qa.md) and the [build log](docs/build-log.md).

## Deployment and limits

Production uses Vercel Hobby, private Blob and Neon PostgreSQL 18 in Singapore. Local Docker and CI use PostgreSQL 17. Apply the migrations with the direct connection, seed the templates, then deploy. `GET /api/health` reports the version and database status. The daily retention job calls `GET /api/cron/sweep` with the cron bearer secret. For a local run, use `npm run storage:sweep`.

DropDesk supports one owner per workspace. Agencies send the link themselves. The service checks file bytes and provides private downloads, with no malware scanning. SVG and supported images can have generated WebP previews. PDF, archive and font files use type icons. HEIC previews depend on decoder availability. Vercel Blob and Neon usage are subject to their platform quotas.

The businesses shown in the screenshots are fictional, and their sample assets were generated for QA. The interface uses Bricolage Grotesque, Figtree and JetBrains Mono, served by Next.js. [Google Fonts](https://fonts.google.com/)
