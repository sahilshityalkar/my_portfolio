/**
 * The model behind grid-template-areas: a rows by columns table of names,
 * the check the browser makes before it accepts one (every name must fill a
 * single rectangle), and the CSS written with its columns lined up.
 */

export const MAX = 8;
export const EMPTY = ".";
export const NAMES = ["header", "nav", "main", "aside", "footer"] as const;
export type Name = (typeof NAMES)[number] | typeof EMPTY;

/** Always MAX by MAX, so shrinking the grid and growing it again keeps what was painted. */
export type Cells = Name[][];

export type Area = {
  name: Exclude<Name, typeof EMPTY>;
  count: number;
  /** The bounding box in grid lines, 1-based: rows r0 to r1, columns c0 to c1. */
  r0: number;
  r1: number;
  c0: number;
  c1: number;
  /** True when the cells fill the bounding box exactly, as the spec requires. */
  rect: boolean;
};

export function blank(): Cells {
  return Array.from({ length: MAX }, () => Array.from({ length: MAX }, () => EMPTY as Name));
}

/** Rows of space-separated names, as you would write them in CSS. */
export function fromRows(rows: string[]): Cells {
  const c = blank();
  rows.forEach((row, r) => row.trim().split(/\s+/).forEach((n, k) => (c[r]![k] = n as Name)));
  return c;
}

/** Every named area in the visible rows and columns, in first-seen order. */
export function analyse(cells: Cells, rows: number, cols: number): Area[] {
  const map = new Map<string, Area>();
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const n = cells[r]![c]!;
      if (n === EMPTY) continue;
      const a = map.get(n);
      if (!a) map.set(n, { name: n, count: 1, r0: r + 1, r1: r + 2, c0: c + 1, c1: c + 2, rect: true });
      else {
        a.count++;
        a.r0 = Math.min(a.r0, r + 1);
        a.r1 = Math.max(a.r1, r + 2);
        a.c0 = Math.min(a.c0, c + 1);
        a.c1 = Math.max(a.c1, c + 2);
      }
    }
  for (const a of map.values()) a.rect = a.count === (a.r1 - a.r0) * (a.c1 - a.c0);
  return [...map.values()];
}

/** The grid-template-areas strings, each column padded to its widest name. */
export function templateRows(cells: Cells, rows: number, cols: number): string[] {
  const widths = Array.from({ length: cols }, (_, c) => Math.max(...Array.from({ length: rows }, (_, r) => cells[r]![c]!.length)));
  return Array.from({ length: rows }, (_, r) => {
    const parts = Array.from({ length: cols }, (_, c) => cells[r]![c]!.padEnd(c === cols - 1 ? 0 : widths[c]!));
    return `"${parts.join(" ")}"`;
  });
}

/** The value on one line, as the preview sets it. */
export function templateValue(cells: Cells, rows: number, cols: number) {
  return Array.from({ length: rows }, (_, r) => `"${cells[r]!.slice(0, cols).join(" ")}"`).join(" ");
}

export function css(cells: Cells, rows: number, cols: number, gap: number, areas: Area[]) {
  const lines = [
    ".layout {",
    "  display: grid;",
    `  grid-template-columns: repeat(${cols}, 1fr);`,
    `  grid-template-rows: repeat(${rows}, 1fr);`,
    ...(gap ? [`  gap: ${gap}px;`] : []),
    "  grid-template-areas:",
    ...templateRows(cells, rows, cols).map((s, i) => `    ${s}${i === rows - 1 ? ";" : ""}`),
    "}",
  ];
  const w = Math.max(0, ...areas.map((a) => a.name.length));
  for (const a of areas) lines.push(`.${a.name.padEnd(w)} { grid-area: ${a.name}; }`);
  return lines.join("\n");
}

export const examples = {
  page: { label: "Page: header, sidebar, footer", rows: ["header header header header", "nav main main aside", "nav main main aside", "footer footer footer footer"] },
  docs: { label: "Docs: full-height nav", rows: ["nav header header", "nav main main", "nav main main", "nav footer footer"] },
  gaps: { label: "Gaps: empty cells with dots", rows: ["header header header .", ". main main aside", ". main main aside", "footer footer footer ."] },
  broken: { label: "Broken: an L-shaped main", rows: ["header header header header", "nav main main main", "nav main aside aside", "footer footer footer footer"] },
} as const;
export type Example = keyof typeof examples;

export function load(e: Example) {
  const rows = examples[e].rows;
  return { cells: fromRows([...rows]), rows: rows.length, cols: rows[0]!.trim().split(/\s+/).length };
}
