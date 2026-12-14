import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "broadcast",
  index: "094",
  title: "Broadcast channel",
  summary:
    "Open this page in two tabs and move one shared marker between them: drag it in one and the other follows, click in the other to take it, with every message on a tape.",
  blurb: "Two tabs of this page pass one marker between them, every message logged.",
  tech: "TypeScript · BroadcastChannel · structured clone · pagehide · Canvas 2D · Pointer Events",
  category: "Browser",
  notes: [
    "`new BroadcastChannel(\"lab-broadcast\")` joins a named channel shared by every tab, window, iframe and worker of the same origin in the same browser profile. `postMessage` sends a structured clone of the message to every other object on that channel, never back to the sender, and nothing goes through a server: close the network and it still works.",
    "The channel delivers and does nothing else. It keeps no list of who is listening and confirms no delivery, so the page builds both. A new tab posts `hello`, every open tab answers here with the marker as it knows it, and a closing tab posts `bye` from `pagehide` with the marker’s last position. If nobody answers within 300 ms the tab makes the marker itself. While a tab drags, it posts at most one move per animation frame, carrying the latest position, rather than one per pointer event.",
    "The hard part is getting two tabs to agree on one holder without a server. The marker carries `v`, the number of times it has changed hands, and `seq`, the number of moves within one holding. A message wins when its `v` is higher; if two tabs take the marker at the same moment both produce the same `v`, and the lower tab id wins. Every tab applies the same rule to the same messages, so they converge without a second round. When the holder closes, the remaining tab with the lowest id adopts the marker by the same reasoning.",
    "The delay on the tape compares the sender’s clock (`performance.timeOrigin` plus `performance.now()`) with the receiver’s. Both come from the same system clock, so the figure is close but not exact; between tabs in the foreground it is usually a millisecond or less, because delivery is a task queued in the other tab, which runs when that tab’s event loop gets to it. A tab in the background may be throttled and answer later.",
  ],
  controls: ["Sheet: drag to move the marker; click in a tab that does not hold it to take it", "Sheet focused: arrow keys move it, Shift for larger steps, Enter takes it", "Pass to tab: hand it to the other tab"],
  added: "2026-12-03",
};
