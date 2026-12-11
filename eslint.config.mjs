import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "apps/**",
    "packages/**",
    "v2/**",
    "v3/**",
    "v4/**",
    "v5/**",
    "v5.5/**",
    "v5.8/**",
    "v6.0/**",
    "v6.2/**",
  ]),
]);

export default eslintConfig;
