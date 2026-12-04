# DropDesk launch pack

For LinkedIn, upload `dropdesk-demo.mp4`, set `dropdesk-video-cover.png` as the video thumbnail, and set the audience to **Anyone**. For a taller mobile feed preview, upload `dropdesk-demo-4x5.mp4` instead. The post copy is in [linkedin-post.md](linkedin-post.md).

| File | Use |
| --- | --- |
| [dropdesk-demo.mp4](dropdesk-demo.mp4) | Silent 1920 × 1080 feature tour at 60 fps |
| [dropdesk-demo-4x5.mp4](dropdesk-demo-4x5.mp4) | Silent 1080 × 1350 mobile recording at 60 fps |
| [dropdesk-video-cover.png](dropdesk-video-cover.png) | Selected 1920 × 1080 thumbnail featuring the actual app |
| [dropdesk-video-cover@2x.png](dropdesk-video-cover@2x.png) | 3840 × 2160 cover export |
| [cover-options/clear-place.png](cover-options/clear-place.png) | CoverLab Glow headline draft |
| [cover-options/scoped-link.png](cover-options/scoped-link.png) | CoverLab draft about scoped access |
| [cover-options/reviewed-version.png](cover-options/reviewed-version.png) | CoverLab draft about version-pinned review |
| [screenshot-request.png](screenshot-request.png) | Agency request at 1920 × 1080 |
| [screenshot-client.png](screenshot-client.png) | Branded client portal at 1920 × 1080 |
| [linkedin-post.md](linkedin-post.md) | LinkedIn draft |

## Recording

Playwright signs Isabel Moreno up through the real app and sets John Doe as the request’s client contact. Chrome captures timestamped frames from a local production build. The 4:5 version records a separate viewport and stacks the agency and client panes. The download scene reads the ZIP created by the app to show the actual archive contents. Each run deletes its own sample workspace.

```powershell
npm run build
npm run start -- --port 3000
# In another terminal
npm run video:light
npm run video:light -- 4x5
# With the local CoverLab preview running on port 4173
npm run video:cover
```

## Cover

ChatGPT ImageGen designed the navy-and-lime composition using the previous CoverLab thumbnail and two DropDesk screenshots as references. The final cover places the original screenshots inside the generated frames so the software controls and text match DropDesk. Render the two sizes with `npm run video:cover -- --design <ImageGen PNG path>`.

<details>
<summary>ImageGen prompt</summary>

> Use case: compositing. Redesign a LinkedIn demo-video cover for DropDesk, a real creative-agency file-collection app. Image 1 is the current cover and typography/branding reference. Images 2 and 3 are exact screenshots of the app's agency review dashboard and Café Lumen upload portal. Make the product itself the dominant visual.
>
> 16:9, clean front-facing editorial product launch cover. Dark DropDesk navy #1B2847 with subtle blue depth and restrained lime #CFD661 accents. Upper-left heading area occupies approximately one-third of the frame. Exact text, “dropdesk”, “03/50”, “Every file.” on one line and “One clear place.” on the next. Use confident Bricolage Grotesque-like white type, lime wordmark accent, and generous safe margins. The remaining two-thirds show a large, bright desktop crop of the real agency interface and one smaller overlapping straight-on client portal. Keep genuine UI labels, color, grid, logo and progress bar from the screenshots. Use the real screenshot pixels as inserts with crisp horizontal type and slight edge shadows. No perspective deformation, browser chrome, device hardware, illustration, people, fabricated UI controls, stock photos, marketing filler, or watermark. Make the navy-and-lime design feel polished, with legible action and actual software visually occupying most of the composition.

</details>
