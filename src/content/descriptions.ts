import { profile } from "./profile";

// The fixed pages' search descriptions. Each stays under 155 characters, so
// results show it whole (tests/meta.test.ts), in the words people search for;
// every claim is on the page it describes.

export const siteDescription = `${profile.role} at ${profile.company}, Mumbai. TypeScript, React and Next.js, with a focus on performance, accessibility and full-stack product work.`;

export const writingDescription = `Notes on frontend engineering by ${profile.name}: performance, layout, typography and shipping products that work.`;

export const labDescription =
  "A hundred small interactive experiments in interfaces, browser APIs, type, layout, motion, graphics, data and sound, each on one idea and explained.";
