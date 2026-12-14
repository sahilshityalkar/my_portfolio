import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "choreography",
  index: "026",
  title: "Choreography",
  summary:
    "A five part sequence built from Web Animations API calls: play it, pause it, reverse it, change its playback rate, or drag through it on a timeline while currentTime is read back from the browser.",
  blurb: "Play, pause, reverse and scrub a five part sequence of Web Animations.",
  tech: "TypeScript · Web Animations API · SVG",
  category: "Motion",
  notes: [
    "Each part of the drawing is its own `Animation`, made by `element.animate()` with keyframes and a timing object. The sequence is nothing more than different delays: the rule starts at 0, the block at 450 ms, the stamp at 950 ms, and so on. All five are started in the same task, but each resolves its own `startTime` when it becomes ready, and an animation handed to the compositor can resolve a frame later than the rest. So after every play, pause, reverse or rate change the code waits for all five `ready` promises and copies the first `startTime` onto the others. The readout of how far apart their `currentTime` values are is the check: it should read 0.0 ms.",
    "`endDelay` is what keeps the sequence together. An animation’s end time is its delay plus its duration plus its `endDelay`, and each part is padded so that all five end at 2400 ms. Without it, each would finish at its own end time, and `reverse()` would set all five rewinding at once from their own ends: the rule would undraw in the same moment the needle swung back, instead of the sequence running backwards. With it the five behave as one timeline. Group and sequence effects that would do this for you are in the Web Animations level 2 draft and are not available in browsers.",
    "`fill: both` holds the first keyframe during the delay and the last after the end, so any time you scrub to shows a complete picture. Scrubbing is only writing `currentTime` to a paused animation; the progress column is `getComputedTiming().progress`, which has the easing applied, so the block reads above 100% while its overshoot curve carries it past its resting place.",
    "Playback rate changes go through `updatePlaybackRate()`, with the sign kept so a reversed sequence stays reversed. Unlike writing `playbackRate`, it waits until the animation is ready before the new rate takes effect, so an animation running on the compositor changes speed without a jump. The current time is kept either way.",
  ],
  controls: [
    "Play or Pause, Reverse, Playback rate",
    "Drag across the timeline to scrub",
    "currentTime slider: arrow keys step 10 ms, Page Up and Page Down jump",
  ],
  added: "2026-12-03",
};
