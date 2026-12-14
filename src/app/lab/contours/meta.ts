import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "contours",
  index: "030",
  title: "Contours",
  summary:
    "A contour map of sample terrain traced with marching squares: change the number of levels and the grid, grow new terrain, and probe any cell to see the case that decides its line.",
  blurb: "Contour lines traced over sample terrain, with any cell open to a probe.",
  tech: "TypeScript · Canvas 2D · Pointer events",
  category: "Graphics",
  notes: [
    "The terrain is value noise. Every point of a square lattice gets a seeded random height, and between lattice points the heights are blended with a quintic curve, so the ground has no creases. Five octaves are added, each with twice the frequency and 0.42 times the weight of the one before: broad hills, then ridges, then small bumps kept small. The result is scaled to 0 to 1000 metres and sampled at the corners of a grid.",
    "Marching squares draws one level at a time. Each grid cell looks at its four corners and asks whether each is above the level, which gives a four bit number from 0 to 15, the case. The case alone says which edges the line crosses and how to pair them up, so the whole algorithm is a sixteen entry table applied to every cell independently. Probe a cell to see its corners, their bits and the case.",
    "Where on an edge the line crosses matters more than it looks. Placing it at the midpoint is enough for the topology but draws stairs that follow the grid; interpolating linearly between the two corner heights puts it where a straight slope between them would meet the level, and the same grid suddenly gives smooth lines. Switch it off to compare.",
    "Cases 5 and 10 are ambiguous: two diagonal corners above, two below, and either the high pair or the low pair could be joined through the cell. Here the average of the four corners decides, a common rule that is consistent between neighbouring cells, so lines never cross or end in the middle of the map. The readout counts how many cells needed it. The heavier index lines are labelled along their length, kept upright, with a gap cut in the line under the number as on a printed map.",
  ],
  controls: [
    "Click or drag on the map: probe a cell",
    "Tab to the probe: arrow keys move it, Shift for five cells",
    "Levels: the contour interval, from 250 m down to 10 m",
  ],
  added: "2026-12-03",
};
