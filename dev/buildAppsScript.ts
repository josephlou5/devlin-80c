import { build, type Plugin } from "vite";

/**
 * Strips the trailing ES module `export { ... };` block so top-level functions
 * remain plain global declarations in Google Apps Script V8.
 */
function stripExportsPlugin(): Plugin {
  return {
    name: "strip-apps-script-exports",
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== "chunk") continue;
        chunk.code = chunk.code.replace(/\n*export\s*\{[^}]*\};\s*$/, "\n");
      }
    },
  };
}

await build({
  configFile: false,
  plugins: [stripExportsPlugin()],
  build: {
    outDir: "build",
    emptyOutDir: false,
    minify: false,
    target: "es2020",
    lib: {
      entry: "appsScript/Main.ts",
      formats: ["es"],
      fileName: () => "Main.gs",
    },
  },
});
