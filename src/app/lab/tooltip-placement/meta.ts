import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "tooltip-placement",
  index: "072",
  title: "Tooltip placement",
  summary:
    "Drag an anchor around a bounded box and watch the two rules that keep its tooltip inside, flip and shift, drawn to scale with every overflow measured.",
  blurb: "Drag an anchor and watch flip and shift keep its tooltip inside the box.",
  tech: "TypeScript · rectangle arithmetic · SVG · Pointer Events · ResizeObserver",
  category: "Interface",
  notes: [
    "Placing a tooltip is arithmetic on four rectangles: the boundary, the padding inside it, the anchor and the tooltip, whose size is measured from the real element with a `ResizeObserver`. The tooltip starts on the preferred side, centred on the anchor and an offset away from it. Its overflow is how far each edge pokes past the padded boundary; positive means outside, and the hatching is exactly that area.",
    "Flip looks only at the main axis: if the preferred side runs out of room, it tries the opposite one and takes it when that one overflows less. It ignores the cross axis on purpose, because a tooltip that is too far right is not helped by moving above or below the anchor. That is shift’s job: it slides the tooltip along the edge until it sits inside the padding.",
    "Order matters. Shift runs after flip, on whichever side won, so the drawing can show the preferred place, the flipped one and the shifted one as three separate rectangles. Run them the other way round and the shift would be measured for a side the tooltip never ends up on.",
    "Shift needs a limit. Slid freely, a tooltip near a corner would leave its arrow pointing at nothing. Here the slide stops while the arrow, kept 12 px from the tooltip’s corners, can still sit on the anchor’s centre line; past that the tooltip is allowed to cross the padding rather than come loose, and the readout says so.",
  ],
  controls: [
    "Drag the anchor: move it inside the box",
    "Arrow keys on the anchor: 4 px, with Shift 20 px",
    "Flip and Shift: switch each rule off to see what it does",
  ],
  added: "2026-12-03",
};
