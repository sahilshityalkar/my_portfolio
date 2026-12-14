import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "l-systems",
  index: "031",
  title: "L-systems",
  summary:
    "Grow a Koch snowflake, a Hilbert curve, a Sierpinski arrowhead and a plant from their grammars: choose the generation and the turn angle, then watch a turtle read the string and draw it.",
  blurb: "Grow curves and a plant from their grammars as a turtle reads each string.",
  tech: "TypeScript · Canvas 2D · requestAnimationFrame",
  category: "Graphics",
  notes: [
    "An L-system is a string and a set of rewriting rules. Every generation replaces each symbol by its rule, all at once, so `F` becomes `F+F--F+F` everywhere in the same pass. Symbols with no rule, like `+` and `-`, are copied as they are. The table beside the drawing counts the symbols and steps of each generation, and the growth readout is the ratio between the last two: the Koch rule has four `F` in it, so each generation has exactly four times the steps of the one before.",
    "The figure only appears when a turtle reads the finished string as orders. A drawing symbol moves it one step forward with the pen down, `+` and `-` turn it by the angle, and `[` and `]` push and pop its position and heading on a stack. That stack is what lets the plant branch: the turtle saves its place, draws a side shoot, and jumps back to carry on up the stem. The deepest branch readout is the largest the stack grew.",
    "Some symbols are never drawn. The Hilbert curve is written with `A` and `B`, which only exist to be rewritten, and `F`, which draws; the arrowhead draws both of its letters. That is why the Hilbert curve draws nothing at generation 0, only a turtle, and one generation later a U of three steps.",
    "The grammar and the geometry are separate. The string at generation 5 does not change when you move the angle slider: only the turtle reads it differently, so the same rules give a snowflake at 60 degrees and a crumpled coastline at 80. The drawing is scaled to fit after the walk, and the scale bar says how long one step came out.",
  ],
  controls: [
    "Grammar: Koch, Hilbert, Sierpinski or the plant",
    "Turtle slider: arrow keys read one symbol at a time",
    "Draw: the turtle reads the whole string in six seconds",
  ],
  added: "2026-12-03",
};
