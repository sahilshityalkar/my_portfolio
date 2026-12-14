import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "distance-fields",
  index: "039",
  title: "Distance fields",
  summary:
    "Combine a circle and a box as signed distance fields by union, intersection or smooth union, drawn as iso-lines, and probe any point to compare the field’s value with the measured distance to the edge.",
  blurb: "Combine a circle and a box as distance fields and probe any point.",
  tech: "TypeScript · Canvas 2D · Path2D",
  category: "Graphics",
  notes: [
    "A signed distance field gives every point one number: how far it is to the nearest edge of a shape, negative inside. The circle’s is the distance to its centre minus the radius; the box’s measures how far the point is past each pair of sides and takes the length of the part that sticks out. The stage samples the combined field on a 3 px grid and traces its level lines with marching squares, so each line is the set of points that many pixels from the edge, and the thick one is the edge itself.",
    "Combining shapes is arithmetic on their fields: the union is the smaller of the two values, the intersection the larger. The section under the stage shows it literally: the combined curve rides the lower or upper of a and b and turns a sharp corner where they cross. The smooth union blends the two wherever they are within k of each other and pulls the result down by up to k/4, which rounds that corner into a fillet. The dotted lines on the stage mark the band where the blend happens; outside it the smooth union is exactly the union.",
    "The probe shows what the field promises. Its dashed circle has the radius the field reports, the empty disc a raymarcher trusts when it steps forward. The solid pencil line goes to the nearest point of the drawn edge, found from the outline’s own segments and then traced again on a quarter pixel grid around the closest stretches, because the 3 px trace cuts the box’s corners by up to a pixel and that error would otherwise read as a fault of the field. Outside a union they agree. Outside an intersection, and inside a union where the shapes overlap, the field only gives a bound and the disc falls short of the edge. Near the blend the smooth union is no longer an exact distance either; the readout says by how much and in which direction. A raymarcher survives a bound, it just takes more steps; it would not survive a value that is too large.",
  ],
  controls: [
    "Drag the probe, or the crosses at the centres of a and b",
    "A handle focused: arrow keys move it 2 px, Shift moves 10",
    "Combine: union, intersection or smooth union",
  ],
  added: "2026-12-03",
};
