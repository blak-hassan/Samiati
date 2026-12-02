import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated build and coverage artifacts.
    ".vercel/**",
    ".turbo/**",
    "coverage/**",
    "dist/**",
    "convex/_generated/**",
    // Agent worktrees and bundled coding-agent tools are not application code.
    ".97-work/**",
    ".fix-work/**",
    "**/.worktrees/**",
    "**/worktrees/**",
    "**/.agent/**",
    "**/.agents/**",
    "**/.codex/**",
    "**/.kilo/**",
    "**/.killo/**",
    "**/.opencode/**",
    ".github/skills/**",
  ]),
]);

export default eslintConfig;
