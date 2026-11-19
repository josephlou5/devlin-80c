import { defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [tailwindcss(), sveltekit()],
  build: {
    // Inline every imported asset (images, fonts, etc.) as a data URL, since
    // the build must be a single self-contained `index.html`.
    assetsInlineLimit: Number.POSITIVE_INFINITY,
  },
  server: {
    watch: {
      ignored: ["**/.jj/**"],
    },
  },
});
