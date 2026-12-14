// typing, or a composite widget that owns its letter keys (a listbox's
// type-ahead, a grid): there, L is the widget's, not the glass's
export const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable ||
    /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) ||
    !!t.closest("[role=listbox],[role=grid],[role=tree],[role=treegrid],[role=application],[role=menu]"));

/** A plain L press that opens or closes the glass. */
export const isGlassKey = (e: KeyboardEvent, letterKeyOn: boolean) =>
  letterKeyOn && !isTyping(e.target) && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "l";
