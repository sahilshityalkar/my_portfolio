import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "undo",
  index: "069",
  title: "Undo",
  summary:
    "Edit a small drawing by dragging or with the keyboard, then undo, redo or scrub the history line, and see each command beside the inverse that takes it back.",
  blurb: "Edit a small drawing, then undo, redo or scrub its history of commands.",
  tech: "React · SVG · Pointer Events · setPointerCapture · ARIA slider",
  category: "Interface",
  notes: [
    "Every change to the drawing is a command object: add, delete, move, resize, hatch. Each one can apply itself to the document and produce its inverse, and undo is nothing more than applying the inverse of the command just before the cursor. The list beside the drawing shows both halves, and the dashed pencil outline on the drawing is where the next undo would put things.",
    "A command has to carry what its inverse needs. A move only needs its offset, because the inverse is the same move negated. A delete has to keep a copy of the shape and its place in the stacking order, because once it is gone the document cannot tell you what it was. Undo a delete and the shape comes back at exactly the same depth.",
    "History is a line with a cursor. Undo and redo move the cursor and apply one command each; scrubbing the timeline is the same thing several times over, and the readout counts the calls. Make a new change after an undo and everything ahead of the cursor is thrown away: the drawn branch under the timeline is what you lost. Editors that keep that branch store a tree instead.",
    "The decision that makes undo feel right is how inputs are grouped. A drag fires dozens of pointer moves but lands as one command, and arrow key nudges to the same shape less than a second apart fold into the command before them, so one Ctrl Z takes back a gesture rather than a single pixel of it. The readout compares the raw inputs with the commands they became.",
  ],
  controls: [
    "Drag a shape: move it; drag its corner: resize",
    "Arrows: move the focused shape; Shift and arrows: resize",
    "H: hatch; Delete or Backspace: remove",
    "Ctrl Z or Cmd Z: undo; with Shift, or Ctrl Y: redo",
    "History: Left and Right step, Home and End jump, Page keys move 5",
    "Click an empty cell: add a block",
  ],
  added: "2026-12-03",
};
