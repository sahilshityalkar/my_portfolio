import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "hatching",
  index: "027",
  title: "Hatching",
  summary:
    "Drag the light around a sphere and a torus and watch them shaded the way a pen plotter would draw them: straight cross-hatched strokes, denser where the surface turns away.",
  blurb: "Move the light around a sphere and a torus drawn in cross-hatched strokes.",
  tech: "TypeScript · Canvas 2D · Signed distance raymarching · Pointer events",
  category: "Graphics",
  notes: [
    "A pen can only make a line or no line, so tone has to come from how many lines cross a spot. Each ray from the eye, one every two or three pixels, is marched through the signed distance functions of a sphere and a torus until it lands on one of them or on the ground. Where it lands, Lambert’s cosine law gives the light: the cosine of the angle between the surface normal and the light, or nothing if a second ray toward the light runs into an object first. Darkness is one minus that.",
    "Tone is mapped not to line spacing but to layers. Four sets of parallel lines are laid across the whole sheet, at 45°, 135°, 0° and 45° again halfway between the first, and each set keeps only the stretches where the darkness passes its threshold: 15, 42, 64 and 84 percent. Every stroke stays perfectly straight and evenly spaced, which is what a plotter draws well, and the bands of tone come out of the thresholds, as the key under the drawing shows. Show tone puts the continuous shading underneath to compare.",
    "The ground is left as bare paper, the way an illustrator would leave it, except in the shadows the objects cast, which get a fixed 50 percent: two layers. Strokes stop where the surface under them changes, so none runs across an outline. At night the paper is dark and the pen is light, so hatching the darkness would draw a negative; the same layers hatch the light instead, as on scratchboard, and the ground near the objects gets one layer with its shadows cut out of it.",
    "The outline is found where neighbouring rays hit different things, or the same torus at depths more than a third of a unit apart, where one side of the ring passes in front of the other. Each such edge between two rays is narrowed by bisection, seven more rays, and the crossings are joined cell by cell as in marching squares, so the outline is exact to a fraction of a pixel even though the rays are a few pixels apart.",
  ],
  controls: [
    "Drag on the drawing: move the light over the half of the sky that faces you",
    "Tab to the light: arrow keys move it, Shift for bigger steps",
    "Azimuth and elevation sliders reach every direction, behind included",
  ],
  added: "2026-12-03",
};
