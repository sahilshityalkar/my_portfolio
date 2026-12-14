import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "svg-path",
  index: "083",
  title: "SVG path",
  summary:
    "Edit a path’s d attribute and see each command listed in plain words; drag its points, flip an arc’s flags, and convert the whole path between absolute and relative commands.",
  blurb: "Edit a path’s d attribute and read every command in plain words.",
  tech: "TypeScript · SVG · getTotalLength · getScreenCTM",
  category: "Tools",
  notes: [
    "The `d` string is parsed here by hand, to the grammar’s rules: a command letter may be left out when it repeats, a `moveto` followed by more pairs continues as `lineto`, numbers may run together when a minus sign or a second decimal point ends the last one (`M.5.5-1-2` is four numbers), and an arc’s two flags are single digits that need no separator. When the parser meets an error it stops, keeps what came before and draws that, which is what browsers do with a broken path.",
    "Every command is then walked into absolute geometry. Uppercase commands are absolute; lowercase ones are offsets from the current point, the end of the previous command. That is why dragging an end point carries the relative commands that follow it, up to the next absolute one: they were written as steps from there. All absolute and All relative rewrite the path without changing a pixel, and the readouts count the shortest form of each (repeated letters dropped, an `L` after an `M` implied, separators left out where a sign, a decimal point or an arc flag already ends a number), since relative paths of small steps are usually the shorter.",
    "`S` and `T` write only part of their curve. The first control point of a smooth cubic is the previous command’s second control reflected through the current point, and a smooth quadratic reflects the whole control; after any other command the reflection collapses onto the current point. The drawing shows these implied controls dashed, because they are nowhere in the string.",
    "An arc is written by its ends, not its centre. Two ellipses of the given radii pass through both ends, and each splits into a small and a large arc, so the large arc and sweep flags pick one of four. The centre in the list is computed with the endpoint to centre conversion from the SVG specification, which also scales the radii up when they are too small to reach.",
  ],
  controls: [
    "Drag a point: move it, snapped to whole units (tenths on a small drawing)",
    "Tab to a point, then arrow keys: move it, Shift for ten",
    "Command list: select a command, toggle an arc’s flags",
    "Sample: three paths to start from",
    "All absolute, All relative: rewrite the path",
  ],
  added: "2026-12-03",
};
