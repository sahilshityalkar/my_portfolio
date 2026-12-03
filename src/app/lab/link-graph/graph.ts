import { about } from "@/content/about";
import { lab } from "@/content/lab";
import { isDraft } from "@/content/types";
import { work } from "@/content/work";
import { featured, posts } from "@/content/writing";
import { builds } from "@/lab/registry";

/**
 * This site's pages and the links between them, built from the same content
 * modules the pages are rendered from and following the links their
 * templates draw (src/app/page.tsx and its sections, work/[slug],
 * writing, writing/[slug], lab, LabPage). Anchors are dropped: /#work is a
 * link to the home page.
 */

export type Kind = "home" | "work" | "writing" | "post" | "lab" | "build";

export type Node = { id: string; kind: Kind; title: string };
/** A directed link; `header` marks the one every page has in its header. */
export type Link = { from: string; to: string; header: boolean };

export const kindNames: Record<Kind, string> = {
  home: "Home",
  work: "Case study",
  writing: "Writing index",
  post: "Note",
  lab: "Lab index",
  build: "Experiment",
};

const plain = (v: unknown, fallback: string) => (isDraft(v) || typeof v !== "string" ? fallback : v);
/** Internal targets of [text](/path) links in a note's prose. */
const prose = (s: string) => [...s.matchAll(/\]\((\/[^)\s]*)\)/g)].map((m) => m[1]!);
const strip = (href: string) => href.replace(/[#?].*$/, "") || "/";

export function siteGraph() {
  const nodes: Node[] = [
    { id: "/", kind: "home", title: "Home" },
    ...work.map((c) => ({ id: `/work/${c.slug}`, kind: "work" as const, title: plain(c.title, `Case ${c.index}`) })),
    { id: "/writing", kind: "writing", title: "Writing" },
    ...posts.map((p) => ({ id: `/writing/${p.slug}`, kind: "post" as const, title: p.title })),
    { id: "/lab", kind: "lab", title: "Lab" },
    ...builds.map((b) => ({ id: `/lab/${b.slug}`, kind: "build" as const, title: `${b.index} ${b.title}` })),
  ];
  const ids = new Set(nodes.map((n) => n.id));
  const seen = new Set<string>();
  const links: Link[] = [];
  const add = (from: string, href: string, header = false) => {
    const to = strip(href);
    const key = `${from} ${to}`;
    if (to === from || !ids.has(to) || seen.has(key)) return;
    seen.add(key);
    links.push({ from, to, header });
  };

  // the page bodies first, so a link that is in both keeps header: false
  // home: work cases, about's proofs, featured notes and the writing index, the lab index and featured experiments
  for (const c of work) add("/", `/work/${c.slug}`);
  for (const c of about.capabilities) if (c.href?.startsWith("/")) add("/", c.href);
  add("/", "/writing");
  for (const p of featured) add("/", `/writing/${p.slug}`);
  add("/", "/lab");
  for (const e of lab.slice(0, 3)) add("/", `/lab/${e.slug}`);
  // case studies: back to /#work, their notes, in-page sources, the next case
  work.forEach((c, i) => {
    const from = `/work/${c.slug}`;
    add(from, "/#work");
    for (const s of c.sections) {
      if (!isDraft(s.body)) for (const pt of s.points ?? []) if (pt.href?.startsWith("/")) add(from, pt.href);
    }
    for (const n of c.notes ?? []) add(from, `/writing/${n}`);
    add(from, `/work/${work[(i + 1) % work.length]!.slug}`);
  });
  // writing: back to /#writing and every note; each note: the index, its prose links, its links, home, the next note
  add("/writing", "/#writing");
  for (const p of posts) add("/writing", `/writing/${p.slug}`);
  posts.forEach((p, i) => {
    const from = `/writing/${p.slug}`;
    add(from, "/writing");
    for (const b of p.body) {
      const texts = b.type === "list" ? b.items : "text" in b ? [b.text] : [];
      for (const t of texts) for (const href of prose(t)) add(from, href);
    }
    for (const l of p.links ?? []) if (l.href.startsWith("/")) add(from, l.href);
    add(from, "/");
    add(from, `/writing/${posts[(i + 1) % posts.length]!.slug}`);
  });
  // the lab: back to /#lab and every experiment; each experiment: the index, the previous and next
  add("/lab", "/#lab");
  builds.forEach((b, i) => {
    const from = `/lab/${b.slug}`;
    add("/lab", from);
    add(from, "/lab");
    if (i > 0) add(from, `/lab/${builds[i - 1]!.slug}`);
    if (i < builds.length - 1) add(from, `/lab/${builds[i + 1]!.slug}`);
  });
  // the header on every page: the name and the section links all lead home
  for (const n of nodes) add(n.id, "/", true);

  return { nodes, links };
}
