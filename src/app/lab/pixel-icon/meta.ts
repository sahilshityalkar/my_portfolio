import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "pixel-icon",
  index: "085",
  title: "Pixel icon",
  summary:
    "Draw a 16 by 16 icon from a palette of eight colours, see the exported PNG at 16 and 32 pixels on light and dark grounds, and save it.",
  blurb: "Draw a 16 by 16 icon in eight colours and save it as a PNG.",
  tech: "TypeScript · Canvas 2D · ImageData · canvas.toDataURL() · image-rendering",
  category: "Tools",
  notes: [
    "The image is indexed: each of the 256 pixels stores a palette slot, not a colour. Change a slot’s colour and every pixel that uses it changes with it, which is how icon formats and old game hardware kept files small and palettes swappable. Slot 0 is transparent and is written to the PNG as alpha 0.",
    "The previews are not redrawn copies. On every edit the pixels become RGBA bytes in an `ImageData`, a canvas encodes them as a PNG with `toDataURL()`, and the very file you would save is what the `img` elements show. Its size and its IHDR header, width, height, bit depth and colour type, are read back from the bytes, so you can see that the browser writes the indexed image as full RGBA anyway.",
    "The previews depend on `image-rendering`. A 16 pixel image shown at 32 CSS pixels, or at 16 CSS pixels on a screen with a pixel ratio of 2, has to be scaled. The default smooth scaling blends neighbours and blurs the edges; `pixelated` repeats each pixel as a block. Switch on smooth scaling to compare: only a preview marked as scaled changes, and a file drawn at the size it is shown at, on a 1x screen, never does.",
    "The 32 pixel export is drawn at twice the size with every pixel repeated, not scaled by the browser. It holds four times the pixels, yet the PNG is nowhere near four times the bytes: a PNG may filter each row against the one above before deflate compresses it, and a repeated row costs almost nothing.",
  ],
  controls: [
    "Editor: drag to draw; Alt and click picks a colour",
    "Arrows move the cursor, Space paints, Shift and an arrow paints as it moves",
    "F fills, I picks, 0 to 8 choose a slot, Ctrl Z or Cmd Z undoes",
  ],
  added: "2026-12-03",
};
