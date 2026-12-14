import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "treemap",
  index: "056",
  title: "Treemap",
  summary: "Lay out the same sample data as a squarified treemap and as slice and dice, change the shape of the box, and compare the mean aspect ratio of each.",
  blurb: "Squarified and slice and dice layouts of the same data, side by side.",
  tech: "TypeScript · Canvas 2D · Pointer Events",
  category: "Data",
  notes: [
    "A treemap gives each item an area proportional to its size, so the only freedom left is the shape of each rectangle. The aspect ratio measured here is the long side over the short side: 1 is a square, 10 is a sliver. Both maps lay out the same items in the same box; the numbers in the header, the table and the ticks under each map are computed from the rectangles each layout produces.",
    "Slice and dice (Shneiderman, 1992) is the original: cut the box into vertical strips, one per group, in data order, then cut each strip horizontally, one slice per item. It never looks at shapes, so a small item in a big group becomes a hairline, and a wide box makes it worse. Squarified (Bruls, Huizing and van Wijk, 2000) sorts each level largest first and fills rows along the shorter side of the space left, closing a row as soon as adding the next item would make its worst rectangle worse.",
    "Squarified pays for its squares with order. Switch on the numbering: slice and dice reads 1, 2, 3 down each strip, squarified scatters them by size. When the order means something, like months, or the map is redrawn as values change and nothing should jump, an ordered layout such as slice and dice or strip layout can be the right choice.",
    "Try the nearly equal sample with a box near 1 : 1. Slice and dice is then about as square as squarified, because equal groups cut into equal parts happen to make near-squares. Its trouble comes from uneven data and from a box whose shape does not suit the cut.",
  ],
  controls: [
    "Point at or tap an item: select it in both maps",
    "Item: select any item by name",
    "Box shape: arrow keys step, Page Up and Page Down jump",
    "Number in data order: label each item with its place in the data",
  ],
  added: "2026-12-03",
};
