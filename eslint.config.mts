import prettier from "eslint-config-prettier";
import svelte from "eslint-plugin-svelte";
import globals from "globals";
import { fileURLToPath } from "node:url";
import ts from "typescript-eslint";
import { includeIgnoreFile } from "@eslint/compat";
import js from "@eslint/js";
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
    rules: { "no-undef": "off" },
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
  }
);
