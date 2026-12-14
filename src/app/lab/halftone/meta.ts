import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "halftone",
  index: "036",
  title: "Halftone",
  summary:
    "Screen a generated picture, or one of your own that stays on your device, into round dots, square dots or lines at the angle and cell size you choose, read any cell under a loupe, and export the result as a PNG.",
  blurb: "Screen a picture into dots or lines and read any cell under a loupe.",
  tech: "TypeScript · Canvas 2D · Path2D · ImageData",
  category: "Graphics",
  notes: [
    "A press prints ink or no ink, never grey. A halftone fakes grey by area: the picture is divided by a screen, a lattice of square cells turned to an angle, and each cell prints one dot that covers as much of the cell as the picture is dark there. Here each cell averages sixteen samples of the picture, four by four across the cell, in linear light, and its ink is one minus that light.",
    "Because the dot’s area is what carries the tone, its size follows the square root of the ink, not the ink itself. A round dot at 50% has a radius of 0.40 of the cell, not 0.25. At pi over four, about 78.5%, round dots touch their four neighbours; past that a circle would overlap and print more ink than asked, so the code clips each dot to its cell and solves for the radius again by bisection, subtracting the four caps that fall outside. That clipping is why dark tones turn into a field of small paper holes. Square dots and lines need no such care: their area is exact up to 100%.",
    "The screen is usually turned to 45 degrees because the eye picks out horizontal and vertical structure more readily than diagonal, so the same dots are less visible as a pattern. Colour printing turns each ink to its own angle so that the four screens do not beat against each other and print moiré.",
    "Ink on the sheet is not taken from the formula: the same dots are drawn again in black on white at the stage’s own resolution and the ink is counted pixel by pixel, antialiased edges included, then set beside the ink in the source so you can see the screen keep the tone. Export PNG draws the same dots again in black on white at 1800 pixels wide. A chosen file is decoded by the browser from an object URL and never sent anywhere.",
  ],
  controls: [
    "Drag on the picture to move the loupe",
    "Loupe focused: arrow keys move one cell, Shift moves five",
    "Sliders: arrow keys step, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
