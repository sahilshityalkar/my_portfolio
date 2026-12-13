/**
 * Short facts on one line, separated by middle dots, that wrap cleanly: each
 * fact keeps its words together, and a dot never ends or starts a line. Each
 * fact carries a dot on its aligned side (before it when the list is set
 * left, after it when set right); the list is pulled past that edge by one
 * dot's width and clipped, so the dot at the edge of every line falls outside
 * the box. A fact longer than the line wraps inside its own box, clear of
 * the clip. Plain text only: the clip would cut a focus ring. The dots have
 * empty alternative text, so a screen reader reads the facts alone.
 */
const START = {
  row: "-ml-[1.4em]",
  item: "before:w-[1.4em] before:shrink-0 before:text-center before:content-['·'_/_'']",
};
const END = {
  row: "-mr-[1.4em] justify-end",
  item: "after:w-[1.4em] after:shrink-0 after:text-center after:content-['·'_/_'']",
};
// set left on a phone, right from md (a section head's aside)
const END_MD = {
  row: "-ml-[1.4em] md:ml-0 md:-mr-[1.4em] md:justify-end",
  item: `${START.item} md:before:hidden md:after:block md:after:w-[1.4em] md:after:shrink-0 md:after:text-center md:after:content-['·'_/_'']`,
};

export function DotList({
  items,
  align = "start",
  className = "",
}: {
  items: string[];
  align?: "start" | "end" | "end-md";
  className?: string;
}) {
  const a = align === "end" ? END : align === "end-md" ? END_MD : START;
  return (
    <span className={`block overflow-hidden ${className}`}>
      <span className={`flex flex-wrap ${a.row}`}>
        {items.map((item) => (
          <span key={item} className={`flex max-w-full text-balance ${a.item}`}>
            {item}
          </span>
        ))}
      </span>
    </span>
  );
}
