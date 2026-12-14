import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "glass",
  index: "001",
  title: "Glass",
  summary:
    "Drag a magnifying lens over a block of text drawn into a WebGL2 texture, and change its power and dispersion to see the image grow and its rim split into colour.",
  blurb: "Move a lens over text and turn up its power and dispersion.",
  tech: "WebGL2 · GLSL · Canvas 2D",
  category: "Graphics",
  notes: [
    "A convex lens held closer to the page than its focal length shows an upright virtual image, magnified by M = f / (f - h), where f is the focal length and h the height above the page (50 mm here). Seen from above, the point under screen position p is c + (p - c) / M, with c the lens centre. That one line is the whole lens: the fragment shader reads the text texture at that address, and the section below draws the same numbers as two traced rays.",
    "Power is proportional to n - 1, and the refractive index n is larger for blue than for red. The Abbe number V = (n_d - 1) / (n_F - n_C) says by how much: the power at the blue F line exceeds the power at the red C line by P / V. The shader gives the red, green and blue channels the magnifications for 656, 588 and 486 nm and samples the texture three times. At the centre the three images coincide; at radius r they sit r (1 - M_red / M_blue) apart, which is why the colour only shows toward the rim.",
    "The dashed circle is the part of the page the lens actually shows, radius R / M. Everything in the ring between it and the rim is hidden behind the glass, and the image jumps at the rim. A real hand magnifier does the same.",
    "The text is drawn into a 2D canvas at up to twice the screen’s pixel density and uploaded as a mipmapped texture only when the size, the theme or the fonts change, so magnified letters still have detail to show. Moving the lens or a slider is one draw call; nothing runs while the page is idle.",
  ],
  controls: [
    "Drag: move the lens, or press anywhere to place it",
    "Arrow keys on the plate: move 8 px, with Shift 40 px",
    "Sliders: arrow keys step, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
