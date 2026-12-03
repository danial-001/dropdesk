# DropDesk — Product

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
## Demo data

The seed creates the Brand kit, Website launch and Event photography templates. Sample people and businesses appear in tests and the recorded demo.

## Success criteria

- [ ] An agency can collect, review and download an entire request.
- [ ] A link gives access only to its own request and expires or revokes immediately.
- [ ] A reviewer can accept only the version they saw.
- [ ] The full client journey fits a 360 px viewport and works by keyboard.
