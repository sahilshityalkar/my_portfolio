type Theme = "day" | "night";

/**
 * A still of an experiment, captured from its own stage in both themes
 * (docs/tools/lab-thumbs.cjs), at 480x360 with a @2x file beside it. The
 * title next to it names the link, so the image is decorative. Each still is
 * mounted on the same paper mat, inset from the frame, so a capture whose
 * labels run to its edge (and the stages' own differing grounds) still reads
 * as one set of prints.
 *
 * Without `theme`, both stills are in the page and only the current theme's
 * is shown (globals.css, .lab-thumb); a hidden lazy image is never fetched.
 * With `theme`, only that still is rendered, whatever the page's theme: the
 * home page's lab is always night. Given `sizes`, the browser picks the file
 * by the width it is shown at; without it, by the screen's pixel ratio.
 */
export function LabThumb({ slug, theme, sizes, className = "" }: { slug: string; theme?: Theme; sizes?: string; className?: string }) {
  const themes: readonly Theme[] = theme ? [theme] : ["day", "night"];
  return (
    <span
      className={`lab-thumb relative block aspect-[4/3] overflow-hidden border border-rule bg-paper-2 p-[clamp(0.375rem,1.4%,0.625rem)] transition-colors group-hover:border-(--rule-strong) ${className}`}
    >
      {themes.map((t) => {
        const file = `/lab/thumbs/${slug}-${t}`;
        return (
          // eslint-disable-next-line @next/next/no-img-element -- fixed-size stills, already sized and compressed
          <img
            key={t}
            src={`${file}.webp`}
            srcSet={sizes ? `${file}.webp 480w, ${file}@2x.webp 960w` : `${file}.webp 1x, ${file}@2x.webp 2x`}
            sizes={sizes}
            alt=""
            width={480}
            height={360}
            loading="lazy"
            decoding="async"
            data-theme-img={theme ? undefined : t}
            className="size-full border border-rule object-cover object-left-top"
          />
        );
      })}
    </span>
  );
}
