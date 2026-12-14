/** The graph's shapes and names, apart from the content it is built from, so
 * the client bundle (Build.tsx) takes the graph as data, not every page's text. */

export type Kind = "home" | "work" | "writing" | "post" | "lab" | "build";

export type Node = { id: string; kind: Kind; title: string };
/** A directed link; `header` marks the one every page has in its header. */
export type Link = { from: string; to: string; header: boolean };
export type Graph = { nodes: Node[]; links: Link[] };

export const kindNames: Record<Kind, string> = {
  home: "Home",
  work: "Case study",
  writing: "Writing index",
  post: "Note",
  lab: "Lab index",
  build: "Experiment",
};
