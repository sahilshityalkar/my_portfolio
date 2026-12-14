import { builds } from "@/lab/registry";

// Only what the palette shows of each experiment reaches the browser.
export const props = () => ({
  experiments: builds.map(({ slug, title, index, category }) => ({ slug, title, index, category })),
});
