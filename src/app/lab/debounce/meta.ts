import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "debounce",
  index: "074",
  title: "Debounce and throttle",
  summary:
    "Type or move the pointer and see your events on a timeline beside what a trailing debounce, a leading debounce, a throttle and requestAnimationFrame would have done with them, then slide the wait and replay the same input.",
  blurb: "Replay your own typing or pointer moves through debounce and throttle.",
  tech: "TypeScript · setTimeout on a virtual clock · requestAnimationFrame · Canvas 2D",
  category: "Interface",
  notes: [
    "The three timer strategies are written the usual way, with one change: `setTimeout`, `clearTimeout` and `now` are passed in. The page records the time of each of your events and replays them through the functions on a virtual clock that logs every timer it runs. That is why the wait slider can redraw the whole history at once, and why every hairline on the stage is a real timer: set, cleared by the next event, or left to fire.",
    "A trailing debounce restarts its timer on every event, so it runs once, a full wait after the input stops. Keep moving and it never runs at all: the longest wait grows with the burst. A leading debounce answers the first event at once and then ignores the rest of the burst, so it never sees the last event. Its next call belongs to the next burst, so the table counts every event after the first of a burst as never delivered. That makes it right for a button that must not fire twice and wrong for a search field.",
    "The throttle runs at most once per wait, on the first event and again at the end of the window if anything arrived inside it, so no wait is longer than the wait and the last event always gets through. `requestAnimationFrame` is a throttle whose window is the next frame: it collects whatever arrives and runs once before the screen updates. With your input that row is the browser’s own frames, recorded live; only the sample assumes 60 Hz. Chromium already delivers `pointermove` at most once per frame, so that row may make no fewer calls than the input; what it buys is the bound: no event waits past the next frame.",
    "Choose by what the handler costs and what it must see. Work that should follow the input continuously (moving something, reading scroll position) belongs on the frame. Work that should happen when the person is done (a request per search) wants a trailing debounce. A throttle sits between, when you need regular updates but each one is expensive.",
  ],
  controls: ["Keys field: type, or hold a key for auto-repeat", "Pointer pad: move across it", "Wait slider: arrow keys step 10 ms"],
  added: "2026-12-03",
};
