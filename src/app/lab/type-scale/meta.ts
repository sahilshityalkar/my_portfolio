import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "type-scale",
  index: "007",
  title: "Type scale",
  summary:
    "Pick a base size and a ratio, read every step of the modular scale set as a specimen and laid on a linear and a logarithmic rule, and copy the custom properties.",
  blurb: "Choose a base and a ratio and read every step of the scale as a specimen.",
  tech: "TypeScript · CSS custom properties · CSS pow() · Canvas 2D",
  category: "Type and layout",
  notes: [
    "A modular scale is a geometric sequence. Step n is the base times the ratio raised to n, so step 1 is base times ratio, step 2 is base times ratio squared, and step minus 1 is base divided by ratio. Every size is the same proportion larger than the one below it, which is what makes a set of headings look related rather than picked one at a time.",
    "The two rules show what that means. On the linear rule the gaps between steps grow by the ratio each time: small steps crowd together, large ones fly apart. On the logarithmic rule the same steps sit at equal distances, because a constant ratio is a constant difference of logarithms. The dotted marks are doublings of the base, and the steps per doubling readout is log 2 divided by log ratio.",
    "The specimen is set with the CSS you copy: each row’s `font-size` is `var(--step-n)`, read from the declarations on the specimen itself. Written with `pow()`, the scale stays live: change `--ratio` or `--step-0` in a media query and every step follows, with no numbers to recompute.",
    "The ratio sets the character of a scale. Small ratios such as 1.125 suit dense interfaces, where many levels must stay close in size; large ones such as 1.5 suit pages with few levels and a lot of contrast between them. The named ratios come from musical intervals, which is where the idea of a scale was borrowed from.",
  ],
  controls: ["Sliders: arrow keys step, Page Up and Page Down jump", "Interval and Write as: choose with the arrow keys"],
  added: "2026-12-03",
};
