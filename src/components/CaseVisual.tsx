import Image from "next/image";
import type { CaseStudy } from "@/content/types";
import { Plate } from "@/components/Plate";

/**
 * The project's technical drawing, the same on the index and the case page.
 * On the index, `asBuilt` (the case's real screenshot) puts the AS BUILT lens
 * over the drawing; case pages call it without, so their plates stay drawings.
 */
export function CaseVisual({ c, seed, asBuilt }: { c: CaseStudy; seed: number; asBuilt?: CaseStudy["image"] }) {
  return <Plate seed={seed} numeral={c.index} caption={`Plate ${c.index}`} kind={c.plate} asBuilt={asBuilt} />;
}

/** The shipped product, framed like a specimen: hairline border and its address. */
export function CaseScreenshot({ c }: { c: CaseStudy }) {
  if (!c.image) return null;
  return (
    <figure className="case-shot border border-(--rule-strong) bg-paper-2">
      <figcaption className="t-meta flex justify-between gap-4 border-b border-(--rule-strong) px-4 py-2.5 text-ink-2">
        {/* on a phone the address alone, so it is not cut short */}
        <span className={c.image.url ? "hidden sm:inline" : ""}>The shipped product</span>
        {c.image.url ? <span className="min-w-0 [overflow-wrap:anywhere]">{c.image.url}</span> : null}
      </figcaption>
      {/* on a phone, the middle of the screen at a size that can be read: the
          product centres its content, so the cropped sides are margin */}
      <div className="relative aspect-square sm:aspect-[1780/1080]">
        <Image src={c.image.src} alt={c.image.alt} fill loading="eager" fetchPriority="high" sizes="(min-width: 1440px) 1344px, (min-width: 640px) calc(100vw - 2 * clamp(1rem, 4vw, 3rem)), calc((100vw - 2 * clamp(1rem, 4vw, 3rem)) * 1.65)" className="object-cover object-top" />
      </div>
    </figure>
  );
}
