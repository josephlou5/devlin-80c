import { fileURLToPath } from "node:url";

import { includeIgnoreFile } from "@eslint/compat";
import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import betterTailwindcss from "eslint-plugin-better-tailwindcss";
import perfectionist from "eslint-plugin-perfectionist";
import svelte from "eslint-plugin-svelte";
import globals from "globals";
import ts from "typescript-eslint";

import svelteConfig from "./svelte.config.js";

const gitignorePath = fileURLToPath(new URL("./.gitignore", import.meta.url));

export default ts.config(
  includeIgnoreFile(gitignorePath),
  js.configs.recommended,
  ...ts.configs.recommended,
  ...svelte.configs.recommended,
  prettier,
  ...svelte.configs.prettier,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: {
      perfectionist,
    },
    rules: {
      "no-undef": "off",
      "perfectionist/sort-imports": [
        "error",
        {
          // SvelteKit and project aliases (`$app/*`, `$env/*`, `$lib/*`,
          // `$components/*`, etc.) all start with `$`.
          internalPattern: ["^\\$"],
          newlinesBetween: 1,
          groups: [
            "side-effect",
            "builtin",
            "external",
            "internal",
            ["parent", "sibling", "index"],
            "unknown",
          ],
        },
      ],
      "perfectionist/sort-named-imports": "error",
      "perfectionist/sort-exports": "error",
      "perfectionist/sort-named-exports": "error",
    },
  },
  {
    files: ["appsScript/**/*.js"],
    languageOptions: {
      // Apps Script V8 files share a global script scope rather than ES modules.
      sourceType: "script",
    },
    rules: {
      // `eslint-plugin-svelte`'s wrapper crashes on `sourceType: "script"`
      // files.
      "svelte/no-inner-declarations": "off",
      // Top-level declarations are exposed globally to Apps Script triggers and
      // `google.script.run`, so only check unused local bindings.
      "@typescript-eslint/no-unused-vars": ["error", { vars: "local" }],
    },
  },
  {
    files: ["**/*.svelte", "**/*.svelte.ts", "**/*.svelte.js"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        extraFileExtensions: [".svelte"],
        parser: ts.parser,
        svelteConfig,
      },
    },
  },
  {
    files: ["**/*.svelte"],
    plugins: {
      "better-tailwindcss": betterTailwindcss,
    },
    rules: {
      ...betterTailwindcss.configs.correctness.rules,
      "better-tailwindcss/enforce-canonical-classes": "error",
      "better-tailwindcss/no-unnecessary-whitespace": "error",
    },
    settings: {
      "better-tailwindcss": {
        entryPoint: "src/app.css",
        rootFontSize: 16,
      },
    },
  }
);
