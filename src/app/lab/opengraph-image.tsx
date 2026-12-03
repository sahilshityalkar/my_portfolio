import { profile } from "@/content/profile";
import { builds } from "@/lab/registry";
import { cardSize, noteCard } from "@/lib/note-card";
import { labLede } from "./lede";

export const size = cardSize;
export const contentType = "image/png";
export const alt = `The lab: small experiments by ${profile.name}`;

export default function OG() {
  return noteCard({ label: "Lab", meta: `${builds.length} experiments`, title: "Lab", kicker: labLede, path: "/lab" });
}
