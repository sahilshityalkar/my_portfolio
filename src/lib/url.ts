/** "https://www.linkedin.com/in/name/" to "linkedin.com/in/name": a link's address as it reads on paper. */
export const shortUrl = (href: string) => href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

/**
 * "LABEL: address" for print. Past about 44 characters a column wraps it, and
 * the browser would break at a hyphen (a parser then joins the halves without
 * it), so the break is set by hand before the last path segment.
 */
export function printUrl(label: string, href: string) {
  const short = shortUrl(href);
  const text = `${label.toUpperCase()}: ${short}`;
  if (text.length <= 44) return text;
  const cut = short.lastIndexOf("/");
  return cut > 0 ? `${label.toUpperCase()}: ${short.slice(0, cut + 1)}\n${short.slice(cut + 1)}` : text;
}
