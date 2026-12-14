import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "tabs",
  index: "066",
  title: "Tabs",
  summary:
    "Drive two tab lists side by side, one that selects as focus moves and one that waits for Enter or Space, and watch each tab’s tabindex, selection and panel loads as you go.",
  blurb: "Two tab lists, one selecting on focus and one waiting for a key, compared.",
  tech: "React · WAI-ARIA tabs · roving tabindex · Web Animations API",
  category: "Interface",
  notes: [
    "Both lists are a single tab stop. Only one tab carries `tabindex` 0, the rest carry -1, so Tab enters the list once and the next Tab goes on to the panel. Inside the list the arrow keys move focus, wrapping at the ends, and Home and End jump: the script calls `focus()` on the next tab itself, because a tab with `tabindex` -1 is never reached by Tab. That is the roving tabindex, and the table under each list shows the attributes as they are rendered.",
    "In the automatic list, moving focus is the same as choosing: every arrow press selects a tab and starts loading its panel. In the manual list the arrows only move focus, and Enter or Space selects. Each panel here waits a simulated delay before it draws, and a load still running when the selection moves on is thrown away, so the counters show the cost of each model. Send the same four keys to both with any delay above 120 ms: the automatic list starts three loads and throws two away, the manual list starts one.",
    "In the manual list, watch where `tabindex` 0 lives. It stays on the selected tab, not on the one with focus. Arrow to Detail without pressing Enter, Tab out to the panel, then Shift Tab back: focus lands on the tab whose panel you were reading, and the log says so. In the automatic list focus and selection never differ, so the question does not arise.",
    "Automatic activation is the better default when panels are already in the page, because it saves a key press on every switch. Manual activation earns its extra key when showing a panel costs something, a request or a heavy render, which is the case the delay slider lets you feel. Every selection here loads its panel again; there is no cache.",
  ],
  controls: [
    "Tab: into a list, then on to its panel",
    "Left and Right: move focus (wraps)",
    "Home and End: first and last tab",
    "Enter or Space: select (manual list)",
    "Click a tab: focus and select",
  ],
  added: "2026-12-03",
};
