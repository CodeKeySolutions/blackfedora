# Asset and editing guide

| File | Dimensions | Intended use |
| --- | --- | --- |
| `assets/launch-square-1080.png` | 1080 x 1080 | Discord, X and Reddit image posts |
| `assets/market-square-1080.png` | 1080 x 1080 | Trading-focused social variant |
| `assets/launch-landscape-1920x1080.png` | 1920 x 1080 | Video thumbnail, landscape social post |
| `assets/launch-vertical-1080x1920.png` | 1080 x 1920 | Shorts/TikTok cover or story |
| `assets/community-banner-1500x500.png` | 1500 x 500 | X profile or community artwork; crop per placement |
| `assets/avatar-512.png` | 512 x 512 | Initial-based profile avatar |

Alt text for launch artwork: “BlackFedora promotional poster in sepia newspaper style with Marrow Bay street artwork and the headline Make your name.” Market variant: “Sepia BlackFedora market artwork with the headline Craft. Trade. Make your move.” Banner: “BlackFedora, Make your name in Marrow Bay, on a dark sepia street backdrop.” Avatar: “BF initials on a warm ivory square.”

## Sources and provenance

Art is reused from `client/assets/art/`: street, docks, market and backroom PNGs. Art direction follows `docs/ART-DIRECTION.md`. No third-party stock footage, licensed music or AI-generated imagery was added. Fonts use system Georgia and Arial; editable layouts retain those family names. Confirm your project's underlying artwork and font distribution rights for your intended commercial use. Font files are not bundled.

The audio is an original mathematical sine-wave ambient bed generated locally by FFmpeg, not a sampled track. Source expressions are in `source/build.mjs`.

PNG exports are accompanied by SVG layouts with embedded scene images. Edit the campaign copy in `source/campaign.json` and rebuild for repeatable results. Layout SVGs can also be opened in a vector editor. The MP4s contain five three-second scenes and subtle center zoom motion; editable card layouts and PNGs are in `video/frames/`.

The vertical layout keeps key copy inside a central region, but platform controls vary. Review the actual preview before upload; the kit does not claim a universal safe zone. Images depict in-world scenery, not UI screenshots. If gameplay footage is wanted later, record an account with non-sensitive demonstration data and replace the scene art.

## Output checks

The builder validates Google copy lengths and standalone X copy lengths, writes a manifest with image dimensions and video probe data, and encodes H.264 video with AAC audio, square pixels and fast-start MP4 metadata. Check `manifest.json` for actual output sizes and media details.
