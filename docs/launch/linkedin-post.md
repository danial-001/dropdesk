# LinkedIn post draft — DropDesk (03/50, repository folder 04)

**Attach** `dropdesk-demo.mp4` with `dropdesk-video-cover.png` as the video thumbnail. Set the audience to Anyone.

---

🚀 Project 03/50: DropDesk

Every agency knows the first two weeks of a project: chasing a logo, the fonts, a signed contract and some photos across email and WhatsApp, then finding out the “logo” is a tiny JPEG from a website. DropDesk asks for every file once, through one private link, and shows at a glance what’s still missing.

What it does
• The agency lists what it needs and sets the size limit for each file. Every format is accepted.
• The client gets one private link in their own brand colours, no account needed
• Every upload is reviewed: accept it, or send it back with a note
• When everything is accepted, download it all as one tidy ZIP

Key engineering decision
A client link is a capability for one request. It can only fill or replace files in that request’s eligible slots, and it closes when it expires or the agency revokes it. DropDesk checks the actual bytes to determine the file type and stores the original privately. In the video, the client replaces the logo while it’s open for review. Accept asks the agency to review version 2 before it can approve it.

Built with Next.js, PostgreSQL and Prisma, with private Vercel Blob storage and direct-to-storage uploads. Covered by unit tests, integration tests on a real Postgres (including the review race and cross-workspace access), and end-to-end tests in Chromium, WebKit and Firefox.

🔗 Live: https://dropdesk-danialwajahat.vercel.app
💻 Source code: https://github.com/danial-001/dropdesk

#BuildInPublic #SoftwareEngineering #NextJS #PostgreSQL #WebDevelopment
