import adapter from "@sveltejs/adapter-static";
import type { Config } from "@sveltejs/kit";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";

const config: Config = {
  // Consult https://svelte.dev/docs/kit/integrations
  // for more information about preprocessors
  preprocess: vitePreprocess(),

  kit: {
    // https://svelte.dev/docs/kit/adapter-static
    // The build output is a single self-contained `build/index.html`, which is
    // served by Apps Script's HtmlService.
    adapter: adapter({ strict: true }),
    output: {
      // Inline all JS and CSS into `index.html`. HtmlService can only serve
      // files that live inside the Apps Script project, so there is nowhere to
      // load separate chunks from.
      bundleStrategy: "inline",
    },
    router: {
      // The app is always served from the web app's fixed `/exec` URL, so
      // routes must live in the hash. Note: page options (`prerender`, `ssr`,
      // etc.) are not allowed in this mode, and in-app links must start with
      // `#/`.
      type: "hash",
    },
    alias: {
      $components: "src/lib/components",
      $lib: "src/lib",
    },
  },
};

export default config;
