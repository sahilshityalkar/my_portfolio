/** "https://www.linkedin.com/in/name/" to "linkedin.com/in/name": a link's address as it reads on paper. */
export const shortUrl = (href: string) => href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
