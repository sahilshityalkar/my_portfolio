import { siteGraph } from "./graph";

// Built on the server from the site's content; the browser gets the graph alone.
export const props = () => ({ graph: siteGraph() });
