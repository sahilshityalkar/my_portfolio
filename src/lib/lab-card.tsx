import type { LabMeta } from "@/lab/types";
import { noteCard } from "./note-card";

/** An experiment's share card: the writing card, labelled with its lab number. */
export function labCard(m: LabMeta) {
  return noteCard({ label: `Lab ${m.index}`, meta: m.category, title: m.title, kicker: m.summary, path: `/lab/${m.slug}` });
}
