import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "raymarching",
  index: "034",
  title: "Raymarching",
  summary:
    "Orbit a scene drawn by a WebGL2 raymarcher in ink on paper, with outlines, hatching and switchable shadows, and see how many steps each pixel’s ray took.",
  blurb: "Orbit an ink-drawn raymarched scene and count the steps each ray took.",
  tech: "WebGL2 · GLSL · Multiple render targets · Canvas 2D",
  category: "Graphics",
  notes: [
    "Nothing here is a mesh. Each object is a signed distance function, a formula that says how far a point is from its surface (the sphere’s is |p| − r), and the scene is the smallest of them. A ray from the eye is advanced by exactly that distance, again and again: no surface can be nearer than the distance just measured, so the step can never overshoot. When the distance falls below a small fraction of the way already travelled, about a pixel’s width at that range, the ray has landed. This is sphere tracing.",
    "Switch Show to Steps, camera rays to see what it costs. Rays that meet a surface head on arrive in a few steps; rays that skim past an edge keep measuring a tiny distance and creep along it, so every silhouette wears a dark halo. A ray that used up all 128 steps without landing would be drawn in the pencil. Shadows add a second march from each lit point toward the light; Steps, shadow rays shows it, and the readouts count it per lit point. A shadow ray that meets an object can stop at once, so the shadows are the cheap part; the rays that escape pay for the whole trip out.",
    "The drawing is two passes. The first writes, for every pixel, the surface normal, which object it hit, its depth and its light into three 8-bit render targets at once. The second reads those back and draws ink wherever a pixel’s neighbours disagree: a different object gives the silhouette, a normal turned by more than about 25 degrees gives the box’s creases, and a jump in depth gives the torus where its near side passes in front of its far side. Tone is not grey but up to four families of parallel lines, laid on where the light falls below each threshold, the way a pen would hatch it. At night, light ink on dark paper, the lines hatch the light instead.",
    "Only one frame is drawn per change, and nothing runs while the view is still. The counts in the readouts do not come back from the GPU: reading pixels back makes the page wait for the GPU to finish. Instead, once the view settles, the same march runs in JavaScript on every fourth pixel across and down. That is tens of thousands of rays, too many for one go, so it runs a few rows at a time, six milliseconds at most per slice, and the page never stops to wait for it.",
  ],
  controls: [
    "Drag the drawing: orbit, across to turn and up or down to rise",
    "Arrow keys on the drawing: turn and rise 5°, with Shift 15°",
  ],
  added: "2026-12-03",
};
