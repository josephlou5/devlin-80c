import { readFile, writeFile } from "node:fs/promises";

import ts from "typescript";
import { build, type Plugin } from "vite";

const BUILT_INDEX_HTML_PATH = "build/index.html";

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

/**
 * Serializes a string as a double-quoted JS literal safe for embedding inside
 * an inline `<script>` tag.
 */
function toSafeStringLiteral(value: string): string {
  return JSON.stringify(value)
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029")
    .replaceAll("</", "<\\/");
}

/**
 * Rewrites a JS AST subtree so it contains no backtick template literals and no
 * regex literals containing `//` or `/*`.
 *
 * Google Apps Script's `HtmlService` runs a legacy ES5 comment stripper over
 * inline `<script>` tags that does not recognize ES6 template literals, so any
 * `//` (such as `https://...`) inside backticks truncates the rest of the line.
 */
function rewriteSubtreeForAppsScript(
  source: string,
  sourceFile: ts.SourceFile,
  root: ts.Node
): string {
  const edits: Array<{ start: number; end: number; text: string }> = [];

  function visit(node: ts.Node): void {
    if (ts.isTaggedTemplateExpression(node)) {
      throw new Error(
        "Tagged template literals are not supported in Apps Script inline " +
          `scripts: ${node.getText(sourceFile).slice(0, 80)}`
      );
    }

    if (ts.isNoSubstitutionTemplateLiteral(node)) {
      edits.push({
        start: node.getStart(sourceFile),
        end: node.getEnd(),
        text: toSafeStringLiteral(node.text),
      });
      return;
    }

    if (ts.isTemplateExpression(node)) {
      const head = toSafeStringLiteral(node.head.text);
      const args: string[] = [];
      for (const span of node.templateSpans) {
        const exprText = rewriteSubtreeForAppsScript(
          source,
          sourceFile,
          span.expression
        );
        const isCommaExpr =
          ts.isBinaryExpression(span.expression) &&
          span.expression.operatorToken.kind === ts.SyntaxKind.CommaToken;
        args.push(isCommaExpr ? `(${exprText})` : exprText);
        if (span.literal.text.length > 0) {
          args.push(toSafeStringLiteral(span.literal.text));
        }
      }
      edits.push({
        start: node.getStart(sourceFile),
        end: node.getEnd(),
        text: `${head}.concat(${args.join(",")})`,
      });
      return;
    }

    if (ts.isRegularExpressionLiteral(node)) {
      const raw = node.getText(sourceFile);
      if (raw.includes("//") || raw.includes("/*")) {
        const lastSlash = raw.lastIndexOf("/");
        const pattern = raw.slice(1, lastSlash);
        const flags = raw.slice(lastSlash + 1);
        edits.push({
          start: node.getStart(sourceFile),
          end: node.getEnd(),
          text:
            `(new RegExp(${toSafeStringLiteral(pattern)},` +
            `${toSafeStringLiteral(flags)}))`,
        });
      }
      return;
    }

    ts.forEachChild(node, visit);
  }

  visit(root);

  const rootStart = ts.isSourceFile(root) ? 0 : root.getStart(sourceFile);
  const rootEnd = ts.isSourceFile(root) ? source.length : root.getEnd();
  if (edits.length === 0) return source.slice(rootStart, rootEnd);

  let result = "";
  let cursor = rootStart;
  for (const edit of edits) {
    result += source.slice(cursor, edit.start) + edit.text;
    cursor = edit.end;
  }
  result += source.slice(cursor, rootEnd);
  return result;
}

/**
 * Post-processes inline `<script>` blocks in `build/index.html` so Apps
 * Script's `HtmlService` cannot truncate code containing `//` or `/*`.
 */
async function sanitizeBuiltHtmlForAppsScript(htmlPath: string): Promise<void> {
  const html = await readFile(htmlPath, "utf8");
  let scriptCount = 0;

  const sanitized = html.replace(
    /(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi,
    (_match, openTag: string, scriptBody: string, closeTag: string) => {
      scriptCount += 1;
      const sourceFile = ts.createSourceFile(
        `inline-${scriptCount}.js`,
        scriptBody,
        ts.ScriptTarget.Latest,
        /*setParentNodes=*/ true,
        ts.ScriptKind.JS
      );
      const rewritten = rewriteSubtreeForAppsScript(
        scriptBody,
        sourceFile,
        sourceFile
      );

      // Verify the rewritten script still parses cleanly in V8.
      new Function(rewritten);

      return `${openTag}${rewritten}${closeTag}`;
    }
  );

  if (scriptCount === 0) {
    throw new Error(`No inline <script> tags found in ${htmlPath}.`);
  }

  await writeFile(htmlPath, sanitized, "utf8");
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

await sanitizeBuiltHtmlForAppsScript(BUILT_INDEX_HTML_PATH);
