import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  // docs/ holds prototypes and tooling scripts, not site code
  { ignores: [".next/**", "out/**", "node_modules/**", "next-env.d.ts", "docs/**"] },
  // the browser specs are CommonJS, like the tooling, so they can require
  // Playwright, which CI installs for its browser job only
  { files: ["tests/browser/**/*.cjs"], rules: { "@typescript-eslint/no-require-imports": "off" } },
];
export default config;
