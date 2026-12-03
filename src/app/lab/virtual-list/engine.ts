import { Fenwick } from "./fenwick";
import { ROWS, row } from "./rows";

/** The height a row is given before it has ever been drawn. */
export const ESTIMATE = 52;

export type Where = "visible" | "overscan" | "kept";
export type Item = { i: number; top: number; h: number; measured: boolean; where: Where };
export type Snapshot = {
  items: Item[];
  first: number;
  last: number;
  active: number;
  scrollTop: number;
  viewport: number;
  total: number;
  measured: number;
  meanHeight: number;
  /** Elements inside the scroller, counted from the DOM after the update. */
  elements: number;
};

const ROW_CLASS =
  "absolute inset-x-0 top-0 cursor-default border-b border-l-2 border-b-rule border-l-transparent px-3 py-2 data-[active=true]:border-l-mark data-[active=true]:bg-(--mark-soft)";
const LEVEL_CLASS = { INFO: "text-ink-3", WARN: "text-ink", ERROR: "text-mark" } as const;

const grouped = (n: number) => n.toLocaleString("en-US");

/**
 * The windowing itself, in plain DOM: it owns the rows inside the sizer,
 * makes the ones in view (plus overscan), measures each the moment it is
 * made, and drops the rest. React only draws the instruments around it.
 */
export class Engine {
  private heights = new Float64Array(ROWS).fill(ESTIMATE);
  private measured = new Uint8Array(ROWS);
  private tree = new Fenwick(ROWS, ESTIMATE);
  private total = ROWS * ESTIMATE;
  private count = 0;
  private sum = 0;
  private nodes = new Map<number, HTMLElement>();
  private width = 0;
  overscan = 4;
  active = 0;

  constructor(
    private scroller: HTMLElement,
    private sizer: HTMLElement,
    private idPrefix: string,
    private publish: (s: Snapshot) => void,
  ) {
    this.width = scroller.clientWidth;
  }

  id(i: number) {
    return `${this.idPrefix}-${i}`;
  }

  private make(i: number) {
    const d = row(i);
    const el = document.createElement("div");
    el.id = this.id(i);
    el.dataset.i = String(i);
    el.setAttribute("role", "option");
    el.setAttribute("aria-setsize", String(ROWS));
    el.setAttribute("aria-posinset", String(i + 1));
    el.className = ROW_CLASS;
    const head = document.createElement("div");
    head.className = "t-meta flex flex-wrap gap-x-3 text-ink-3";
    for (const [text, cls] of [
      [`#${String(i).padStart(6, "0")}`, "tabular-nums text-ink-2"],
      [d.time, "tabular-nums"],
      [d.level, LEVEL_CLASS[d.level]],
      [d.service, ""],
    ] as const) {
      const s = document.createElement("span");
      s.textContent = text;
      if (cls) s.className = cls;
      head.append(s);
    }
    const p = document.createElement("p");
    p.className = "t-mono mt-1 leading-snug [overflow-wrap:anywhere] text-ink-2";
    p.textContent = d.text;
    el.append(head, p);
    return el;
  }

  /** Record a measured height and keep the tree and total in step. */
  private record(i: number, h: number) {
    if (!this.measured[i]) {
      this.measured[i] = 1;
      this.count++;
      this.sum += h;
    } else this.sum += h - this.heights[i]!;
    const d = h - this.heights[i]!;
    if (Math.abs(d) < 0.01) return false;
    this.heights[i] = h;
    this.tree.add(i, d);
    this.total += d;
    return true;
  }

  /** The visible rows for the current scroll position. */
  private span() {
    const top = this.scroller.scrollTop;
    const vh = this.scroller.clientHeight;
    const first = this.tree.find(top);
    const last = this.tree.find(top + Math.max(1, vh) - 1);
    return { top, vh, first, last };
  }

  /**
   * Bring the DOM in line with the scroll position. New rows are measured as
   * soon as they are made; if any came out taller or shorter than estimated,
   * the first visible row is held still (scrollTop corrected by the change
   * above it) and the window is worked out again.
   */
  paint() {
    const sc = this.scroller;
    let s = this.span();
    for (let pass = 0; pass < 5; pass++) {
      const a = Math.max(0, s.first - this.overscan);
      const b = Math.min(ROWS - 1, s.last + this.overscan);
      for (const [i, el] of this.nodes) {
        if ((i < a || i > b) && i !== this.active) {
          el.remove();
          this.nodes.delete(i);
        }
      }
      const fresh: number[] = [];
      const want = [this.active];
      for (let i = a; i <= b; i++) want.push(i);
      for (const i of want) {
        if (this.nodes.has(i)) continue;
        const el = this.make(i);
        el.style.transform = `translateY(${this.tree.sum(i)}px)`;
        this.sizer.append(el);
        this.nodes.set(i, el);
        fresh.push(i);
      }
      if (!fresh.length) break;
      // one layout for all the new rows, then read them
      const anchor = s.first;
      const offset = this.tree.sum(anchor) - s.top;
      let changed = false;
      for (const i of fresh) changed = this.record(i, this.nodes.get(i)!.getBoundingClientRect().height) || changed;
      if (!changed) break;
      this.sizer.style.height = `${this.total}px`;
      const want2 = this.tree.sum(anchor) - offset;
      if (Math.abs(want2 - sc.scrollTop) > 0.5) sc.scrollTop = want2;
      s = this.span();
    }
    this.sizer.style.height = `${this.total}px`;
    for (const [i, el] of this.nodes) {
      el.style.transform = `translateY(${this.tree.sum(i)}px)`;
      const on = i === this.active;
      el.dataset.active = String(on);
      el.setAttribute("aria-selected", String(on));
    }
    this.report(s);
  }

  private report(s: ReturnType<Engine["span"]>) {
    const a = Math.max(0, s.first - this.overscan);
    const b = Math.min(ROWS - 1, s.last + this.overscan);
    const items: Item[] = [...this.nodes.keys()]
      .sort((x, y) => x - y)
      .map((i) => ({
        i,
        top: this.tree.sum(i),
        h: this.heights[i]!,
        measured: !!this.measured[i],
        where: i >= s.first && i <= s.last ? "visible" : i >= a && i <= b ? "overscan" : "kept",
      }));
    this.publish({
      items,
      first: s.first,
      last: s.last,
      active: this.active,
      scrollTop: s.top,
      viewport: s.vh,
      total: this.total,
      measured: this.count,
      meanHeight: this.count ? this.sum / this.count : ESTIMATE,
      elements: this.scroller.getElementsByTagName("*").length,
    });
  }

  /** Scroll the least distance that shows row i whole. */
  reveal(i: number) {
    const sc = this.scroller;
    for (let k = 0; k < 4; k++) {
      const top = this.tree.sum(i);
      const h = this.heights[i]!;
      const st = sc.scrollTop;
      const vh = sc.clientHeight;
      const next = top < st ? top : top + h > st + vh ? top + h - vh : st;
      if (Math.abs(next - st) < 0.5) break;
      this.sizer.style.height = `${this.total}px`;
      sc.scrollTop = next;
      this.paint();
    }
    this.paint();
  }

  setActive(i: number, reveal = true) {
    this.active = Math.max(0, Math.min(ROWS - 1, i));
    if (reveal) this.reveal(this.active);
    else this.paint();
  }

  /** Rows that fit in the viewport now, for Page Up and Page Down. */
  page() {
    const s = this.span();
    return Math.max(1, s.last - s.first);
  }

  /**
   * Text wraps differently at a new width, so every measurement is stale:
   * start again from the estimate, keeping the first visible row in place.
   */
  relayout(force = false) {
    const sc = this.scroller;
    const w = sc.clientWidth;
    if (!force && w === this.width) return this.paint();
    this.width = w;
    const s = this.span();
    const offset = this.tree.sum(s.first) - s.top;
    this.heights.fill(ESTIMATE);
    this.measured.fill(0);
    this.tree.fill(ESTIMATE);
    this.total = ROWS * ESTIMATE;
    this.count = 0;
    this.sum = 0;
    for (const [i, el] of this.nodes) this.record(i, el.getBoundingClientRect().height);
    this.sizer.style.height = `${this.total}px`;
    sc.scrollTop = this.tree.sum(s.first) - offset;
    this.paint();
  }

  destroy() {
    for (const el of this.nodes.values()) el.remove();
    this.nodes.clear();
  }
}

export { grouped };
