# DropDesk — Design Direction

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

**Typography:** Bricolage Grotesque for page titles, numbers and the wordmark. Use 740 for titles, 720 for section headings and 800 for the wordmark. Figtree 400–700 for UI and body. JetBrains Mono for link codes, file sizes and file metadata. Desktop page titles top out at 34 px and section headings sit at 19 px.

**Logo:** the "drop over an open tray" mark (see the image and `brand/superseded-v0-tangerine/brand-board.html` for SVG construction: a drop above a U-shaped tray, 17/64 tile radius). Recolour: lime drop, white or navy tray; wordmark "drop" + "desk", lowercase Bricolage 800, "desk" in lime on navy and navy-700 on light backgrounds. Build `public/brand/` SVGs: mark, mark-on-tile, lockup light, lockup dark, favicon set, `apple-touch-icon`, Open Graph image 1200×630.

### Screens (all states: empty, loading skeleton, error, conflict)

- **Agency shell:** navy sidebar with logo, workspace switcher look (single workspace in v1, shows name + chevron menu with Settings and Sign out), nav Overview / Requests / Files / Brand kits with the active item on a lighter navy pill with a lime left marker, user avatar at the bottom. Top bar: breadcrumb (home › Requests / Café Lumen), "Search files…" field, avatar, bell with unread dot. Below 1024 px the sidebar becomes a drawer.
- **Request detail:** exactly the brand image: title + subtitle, "Share request ↗" navy button and "…" menu; a summary strip "7 of 10 received" + 10-segment bar + counts + "🔒 Link expires in 5 days"; tabs with counts; grid/list toggle; slot cards (thumbnail area, label, file name in small text, state row) and dashed empty cards for Missing slots; the selected card gets a lime-tinted border. Right side panel (≥ 1280 px, otherwise a sheet): title, file name, large preview, the note box, **Request changes** (outline) and **Accept file** (lime, full width), version list.
- **Client page `/r/[token]`:** header band in the client's brand colour with their logo and name ("Café Lumen"), "Upload your files", greeting with the remaining count, slot rows (type icon · label · hint · file name or **Upload** button in the brand colour · green check when accepted, note shown for Needs changes), footer "🔒 Secure link" and "powered by dropdesk". Mobile-first: one column at 360 px, large touch targets, upload works from the phone's file picker and camera roll.
- **Brand colour handling:** compute the readable text colour (white or navy) for the client's colour; if neither reaches 4.5:1, darken the colour for the header and tell the agency in the form ("We'll use a slightly darker green so text stays readable").
- **Public home:** an original studio photograph fills the left half of `/` on desktop. Sign-in and account creation share one borderless form on the right. At 760 px and below the image becomes a short band above the form. The old sign-in and sign-up links redirect to the equivalent home view.
- **Overview, Requests list, Files, Brand kits and Settings:** use compact heading and metric styles, flat rows and horizontal separators. Show each client logo on its request row when available. Keep the closed link and error pages in the same type and color system.
- **Motion:** 150–200 ms ease-out; upload progress bars; slot card state change does a short check-mark draw. Respect `prefers-reduced-motion`.
- **Copy and voice:** friendly, specific, short, like a good project manager. No exclamation marks, no "Oops", no error codes in the UI.

### Responsive and accessibility

360 → 1440 px with no horizontal scroll. Drop zones are also real buttons with a file input. Upload progress announced through `aria-live`. Tabs, menus and dialogs via Radix. Visible focus ring (navy-700, 2 px, offset 2). Keyboard review shortcuts documented in a `?` dialog. Run axe on every page in e2e.
