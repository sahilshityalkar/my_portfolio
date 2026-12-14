import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "dialog",
  index: "071",
  title: "Dialog",
  summary:
    "Open a real modal dialog and watch the browser keep its four promises, recorded as they happen: focus moves in, the page goes inert, Escape closes, focus comes back.",
  blurb: "A real modal dialog, checked against the four promises it makes.",
  tech: "HTML dialog · showModal() · form method=dialog · closedby · focusin · top layer",
  category: "Interface",
  notes: [
    "The dialog above is a plain dialog element opened with `showModal()`, and no script traps focus or restores it. The trace is written by listeners on the document (`focusin`, `keydown`, `click`) and on the dialog (`submit`, `cancel`, `close`), so every row is something the browser did, timed from the moment `showModal()` was called.",
    "`showModal()` puts the dialog in the top layer, above every `z-index`, with a `::backdrop` behind it, and makes every node outside it inert: not focusable, not clickable, hidden from assistive technology. The count of inert tab stops is taken over this whole page, header and footer included, by that rule. A click on the backdrop reaches the dialog element itself, which is why `e.target === dialog` is the usual test for a click outside.",
    "Where focus lands on opening is the detail most dialogs get wrong. Without `autofocus` the browser picks the first focusable element in tree order, which here, as in many dialogs, is the close button in the corner. Put `autofocus` on the field the person came to fill in, or, when the content should be read first, on the heading with `tabindex=-1` so that it can take focus without becoming a tab stop. On close the browser returns focus to the element that had it before `showModal()`, and the trace shows that it does so before the `close` event fires.",
    "Escape is a close request: it fires `cancel`, then the dialog closes with an empty `returnValue`. A form with `method=dialog` closes it too and sets `returnValue` to the value of the button that submitted it. The `closedby` attribute decides which requests count: `any` adds a click outside, `none` leaves only the buttons. Switch to `show()` to see what the modal promises are worth: nothing goes inert and Tab walks straight out.",
  ],
  controls: [
    "Edit sheet details: opens the dialog",
    "Tab and Shift Tab: move within the dialog",
    "Escape: a close request",
    "Selects: how the next opening behaves",
  ],
  added: "2026-12-03",
};
