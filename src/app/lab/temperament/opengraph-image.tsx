import { labCard } from "@/lib/lab-card";
import { cardSize } from "@/lib/note-card";
import { meta } from "./meta";

export const size = cardSize;
export const contentType = "image/png";
export const alt = `${meta.title}, an experiment in the lab`;

export default function OG() {
  return labCard(meta);
}
