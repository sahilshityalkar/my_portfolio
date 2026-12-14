import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "json-explorer",
  index: "080",
  title: "JSON explorer",
  summary:
    "Paste JSON and walk it as a collapsible tree: copy the path of any node as JavaScript, jq or a JSON Pointer, see how many bytes each branch takes, and find the exact line and column where invalid JSON breaks.",
  blurb: "Paste JSON to walk it as a tree, copy any node’s path, and find where it breaks.",
  tech: "TypeScript · a recursive descent parser · ARIA tree · Clipboard API",
  category: "Tools",
  notes: [
    "`JSON.parse` gives you the values and nothing else: no positions, no sizes, and an error message whose wording and detail depend on the browser. So the page parses the text itself, with a small recursive descent parser that follows RFC 8259 to the letter. Every value remembers where it starts and ends in the source, how many bytes it takes once the whitespace between tokens is gone, and how many values sit under it. When the text is not JSON, the parser stops at the first character that cannot belong there and says why in words, with the line and column; the browser’s own message is shown beside it for comparison.",
    "Most invalid JSON is a JavaScript habit: a trailing comma, single quotes, an unquoted name, a comment, `undefined` or `NaN`. The parser recognises each of these by name rather than reporting an unexpected token, because the fix is different for each.",
    "Valid JSON can still lose information on its way into JavaScript, and the tree marks where. A number is read into a double, which holds every integer only up to 2^53, so a large ID such as a tracking number comes back changed; numbers past about 1.8e308 become `Infinity`. An object may repeat a name, and `JSON.parse` keeps only the last one. The last example shows both.",
    "The three paths name the same node in different worlds. A JavaScript path needs brackets and quotes for a name like `unit-price`; jq quotes it after a dot; a JSON Pointer (RFC 6901, used by JSON Patch and JSON Schema) needs no quotes at all, but writes `~` as `~0` and `/` as `~1`, since `/` separates its steps.",
  ],
  controls: [
    "Tree: Up and Down move, Right opens or steps in, Left closes or steps out, Home and End jump, Enter toggles",
    "Copy: the path of the selected node",
    "Show in the source: selects its text in the editor",
  ],
  added: "2026-12-03",
};
