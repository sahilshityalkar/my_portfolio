/**
 * Lines of a file, from the first line that contains `from`, with their common
 * indent taken off. Pure, so the lab pages and the tests share it.
 */
export function excerptLines(source: string, from: string, lines: number): string | null {
  const all = source.split("\n");
  const start = all.findIndex((l) => l.includes(from));
  if (start < 0) return null;
  const picked = all.slice(start, start + lines);
  const indent = Math.min(...picked.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length));
  return picked.map((l) => l.slice(indent)).join("\n");
}
