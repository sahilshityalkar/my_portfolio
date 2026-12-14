import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "optimistic-ui",
  index: "070",
  title: "Optimistic UI",
  summary:
    "Change a few counts against a simulated server whose latency and failure rate you set, and watch an optimistic view, a snapshot rollback and a waiting view disagree until the answers come back.",
  blurb: "Click against a simulated server and watch three views disagree.",
  tech: "React · requestAnimationFrame · aria-live · Canvas 2D",
  category: "Interface",
  notes: [
    "Every press sends a request to a simulated server. It arrives halfway through its latency, where the server applies it or rejects it (it also refuses anything that would take a count below zero), and the answer comes back at the end. Each request takes between half and one and a half times the latency you set, so a later click can be answered first. The drawing shows every trip: out in ink, the server’s verdict as a ring or a cross, the way back in ink or in dashed pencil when it carries a failure.",
    "The waiting view only shows what the server has confirmed, so it is always right and always late. The optimistic view shows the change at once, and when a request fails it has to take that change back. It does so by keeping the confirmed value apart and replaying every request still in flight on top of it: a failure simply drops out of the replay, and the requests around it stay.",
    "The snapshot column is the shortcut many hand-written rollbacks take: remember the value before each change and restore it on failure. The sample on load shows where that breaks. Three quick clicks on A2, the middle one fails while the third is still in flight; restoring the middle one’s snapshot also erases the third, and the count ends one copy short of the server. Nothing is pending and the screen is simply wrong. React’s `useOptimistic` works the replay way for the same reason.",
    "A rollback is a change the reader did not make, so each one is announced through a polite live region with the value now shown. The stage clock only runs while a request is in flight, which is why the time axis counts seconds of activity and leaves idle gaps out.",
  ],
  controls: ["+ and −: send a request for that sheet", "Sliders: arrow keys step, Page Up and Page Down jump"],
  added: "2026-12-03",
  excerpt: {
    file: "sim.ts",
    from: "/** Confirmed plus every change still in flight",
    lines: 6,
    caption: "sim.ts: the optimistic count is replayed from the confirmed one, so a failure just drops out",
  },
};
