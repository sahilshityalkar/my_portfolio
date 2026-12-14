import Image, { getImageProps } from "next/image";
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

/** The live product’s public page, framed like a specimen: hairline border and its address. */
export function CaseScreenshot({ c }: { c: CaseStudy }) {
  if (!c.image) return null;
  return (
    <figure className="case-shot border border-(--rule-strong) bg-paper-2">
      <figcaption className="t-meta flex justify-between gap-4 border-b border-(--rule-strong) px-4 py-2.5 text-ink-2">
        {/* on a phone the address alone, so it is not cut short */}
        <span className={c.image.url ? "hidden sm:inline" : ""}>The live public page</span>
        {/* the address opens the product itself: on a phone the picture is an
            overview, and the live page is where its words can be read */}
        {c.image.url ? (
          <a href={`https://${c.image.url}`} target="_blank" rel="noreferrer" className="link-draw min-w-0 text-ink [overflow-wrap:anywhere]">
            {c.image.url} <span aria-hidden="true">↗</span>
          </a>
        ) : null}
      </figcaption>
      {/* the reply cards at their own shape: nothing cropped, and on the
          text column their words are set near body size. On a phone, the
          product's own phone layout of the first card, so it can be read */}
      {c.image.detail?.phone ? (
        <div className="p-3">
          <ArtDirected detail={c.image.detail} phone={c.image.detail.phone} />
        </div>
      ) : c.image.detail ? (
        <Image
          src={c.image.detail.src}
          alt={c.image.detail.alt}
          width={c.image.detail.width}
          height={c.image.detail.height}
          loading="eager"
          fetchPriority="high"
          sizes="(min-width: 1024px) 60vw, calc(100vw - 2 * clamp(1rem, 4vw, 3rem))"
          className="block h-auto w-full"
        />
      ) : (
        <div className="relative aspect-[1780/1080]">
          <Image src={c.image.src} alt={c.image.alt} fill loading="eager" fetchPriority="high" sizes="(min-width: 1440px) 1344px, calc(100vw - 2 * clamp(1rem, 4vw, 3rem))" className="object-cover object-top" />
        </div>
      )}
    </figure>
  );
}

/** One picture, two crops: below sm the phone layout, above it the wide crop.
 * Each crop keeps its own aspect ratio from the first frame, so nothing
 * shifts when the image arrives. */
function ArtDirected({
  detail,
  phone,
}: {
  detail: { src: string; width: number; height: number; alt: string };
  phone: { src: string; width: number; height: number };
}) {
  const common = { alt: detail.alt, loading: "eager" as const, fetchPriority: "high" as const };
  const {
    props: { srcSet: wide },
  } = getImageProps({ ...common, src: detail.src, width: detail.width, height: detail.height, sizes: "(min-width: 1024px) 60vw, calc(100vw - 2 * clamp(1rem, 4vw, 3rem))" });
  const {
    props: { srcSet: narrow, ...rest },
  } = getImageProps({ ...common, src: phone.src, width: phone.width, height: phone.height, sizes: "calc(100vw - 2 * clamp(1rem, 4vw, 3rem) - 1.5rem)" });
  return (
    <picture>
      <source media="(min-width: 640px)" srcSet={wide} sizes="(min-width: 1024px) 60vw, calc(100vw - 2 * clamp(1rem, 4vw, 3rem))" />
      <source srcSet={narrow} />
      {/* getImageProps feeds a <picture>, as the Image docs show for art direction */}
      <img
        {...rest}
        alt={detail.alt}
        className="block h-auto w-full aspect-(--ar-phone) sm:aspect-(--ar-wide)"
        style={{ ["--ar-phone" as string]: `${phone.width} / ${phone.height}`, ["--ar-wide" as string]: `${detail.width} / ${detail.height}` }}
      />
    </picture>
  );
}
