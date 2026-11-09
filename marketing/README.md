# BlackFedora marketing kit

Prepared 24 October 2026. Campaign: **Make your name in Marrow Bay.**

BlackFedora is a persistent, text-based browser mafia game with crafting, player trading, families and turf. This kit uses the product name in the README and the existing game artwork. All creative is promotional artwork, not a gameplay recording.

## Start here

1. Read [the campaign brief](documents/01-campaign-brief.md).
2. Copy posts from the Discord, X, Reddit and video documents in `documents/`.
3. Use `assets/` for PNG creatives and `video/` for the finished 15-second MP4 ads.
4. Replace `{{GAME_URL}}`, `{{DISCORD_INVITE}}` and `{{PROFILE_LINK}}` in copy before posting. The rendered assets use “Play in your browser” so no invented domain appears in the artwork.
5. Google search copy is in `documents/03-google-ads.md` and `copy/google-search-assets.csv`. The CSV is a copy worksheet, not a Google Ads Editor import.

Open [preview.html](preview.html) to review the posters and both videos locally. Documents are Markdown, readable in an editor and pasteable into Google Docs. Nothing has been posted, uploaded or booked.

## Deliverables

| Location | Contents |
| --- | --- |
| `documents/01-campaign-brief.md` | Positioning, audience, campaign schedule and measurement |
| `documents/02-discord.md` | Announcement, community intro, feedback and update copy |
| `documents/03-google-ads.md` | Search campaign, 15 headlines, 4 descriptions, keywords and negatives |
| `documents/04-reddit.md` | Organic disclosure, feedback post, paid variants and response copy |
| `documents/09-reddit-paid-campaign.md` | €200 / ten-day paid Reddit draft targeting Netherlands and UK, with two ads, setup steps, and measurement gaps |
| `documents/05-x-twitter.md` | Organic posts, thread, paid variants and profile bio |
| `documents/06-tiktok-youtube.md` | Scripts, captions, titles, shot list and upload guidance |
| `documents/07-asset-guide.md` | Dimensions, provenance, editing and source references |
| `copy/` | Search copy CSV and URL tracking worksheet |
| `assets/` | Square, landscape, vertical and banner PNGs, avatar and editable SVG layouts |
| `video/` | 15-second 1080p vertical and landscape H.264/AAC ads, SRT and frames |
| `source/` | Reproducible asset/video builder and campaign configuration |

## Rebuild

From the repository root, after `npm install`:

```powershell
node marketing/source/build.mjs
```

Requires FFmpeg on PATH, or set `MARKETING_FFMPEG` to its executable. Sharp is already a project dependency. Layouts use Georgia and Arial; typography can vary by installed fonts. Rebuild only posters with `node marketing/source/build.mjs --assets-only`.

These files are local campaign drafts. Confirm the public destination and account links before use. No audience numbers, launch date, earnings claims or player testimonials are invented.
