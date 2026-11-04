# Vector artwork sources

Each `.svg` in this folder is a standalone, editable vector version of the game's
original artwork, including its gradients and filters. Open these files in
Inkscape, Illustrator, or another SVG editor. Shapes remain vectors; film grain
and other SVG filters may be rasterized by an editor when exporting to other formats.

- `skyline.svg`: city banner.
- Scene names such as `bank.svg`, `street.svg`, and `docks.svg`: location artwork.
- `icon-*.svg`: item icons, drawn in black for use as theme-coloured masks.
- `noise.svg`: procedural paper texture.

The canonical drawings live in `scripts/art-sources/`. Run `npm run build:art`
from the repository root to regenerate these SVGs and the PNG assets used by the
game. Regeneration overwrites these SVGs, so save manual editor changes under a
different filename or incorporate them into the generators before rebuilding.
