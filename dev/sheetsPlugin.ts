import { loadEnv, type Plugin } from "vite";

import {
  parseDatabase,
  SHEET_NAMES,
  type SheetName,
  type SheetValues,
} from "../appsScript/parser.ts";

const DEV_DATABASE_PATH = "/__dev/database";
const GVIZ_RESPONSE_PREFIX = "google.visualization.Query.setResponse(";

interface GvizCell {
  v?: string | number | boolean | null;
  f?: string;
}

interface GvizResponse {
  status?: string;
  errors?: Array<{ message?: string; detailed_message?: string }>;
  table?: {
    cols?: Array<{ label?: string }>;
    rows?: Array<{ c?: Array<GvizCell | null> }>;
  };
}

/**
 * Vite dev-only plugin that serves `/__dev/database` by querying a
 * link-viewable Google Spreadsheet via Google's `gviz` JSON endpoint.
 *
 * Uses `configureServer`, so none of this code is bundled into
 * `build/index.html`.
 */
export function devSheetsPlugin(): Plugin {
  return {
    name: "dev-sheets-gviz",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(DEV_DATABASE_PATH, async (_req, res) => {
        try {
          const env = loadEnv(server.config.mode, server.config.root, "");
          const spreadsheetId = (env.DEV_SPREADSHEET_ID ?? "").trim();
          if (!spreadsheetId) {
            throw new Error(
              "`DEV_SPREADSHEET_ID` is not set. " +
                "Add `DEV_SPREADSHEET_ID=<spreadsheet-id>` to a `.env` file."
            );
          }

          const entries = await Promise.all(
            SHEET_NAMES.map(
              async (sheetName): Promise<[SheetName, string[][]]> => [
                sheetName,
                await fetchSheetValues(spreadsheetId, sheetName),
              ]
            )
          );
          const sheetValues = Object.fromEntries(entries) as SheetValues;
          const database = parseDatabase(
            `Local dev (${spreadsheetId})`,
            sheetValues,
            { skipFormulaRow: false }
          );

          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify(database));
        } catch (error) {
          const message =
            error instanceof Error ? error.message : String(error);
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ error: message }));
        }
      });
    },
  };
}

async function fetchSheetValues(
  spreadsheetId: string,
  sheetName: SheetName
): Promise<string[][]> {
  const url =
    "https://docs.google.com/spreadsheets/d/" +
    encodeURIComponent(spreadsheetId) +
    `/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(sheetName)}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `Failed to fetch sheet "${sheetName}" (HTTP ${response.status}).`
    );
  }

  const text = await response.text();
  const payload = parseGvizJson(text, sheetName);
  if (payload.status === "error") {
    const detail =
      payload.errors?.[0]?.detailed_message ??
      payload.errors?.[0]?.message ??
      "Unknown Google Sheets query error.";
    throw new Error(`Google Sheets error for "${sheetName}": ${detail}`);
  }

  const cols = payload.table?.cols ?? [];
  const rows = payload.table?.rows ?? [];
  const headers = cols.map((col) => col.label ?? "");
  const dataRows = rows.map((row) => (row.c ?? []).map(formatGvizCell));
  return [headers, ...dataRows];
}

function parseGvizJson(text: string, sheetName: SheetName): GvizResponse {
  const prefixIndex = text.indexOf(GVIZ_RESPONSE_PREFIX);
  const start = prefixIndex === -1 ? -1 : text.indexOf("{", prefixIndex);
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error(
      `Google Sheets returned an unexpected response for "${sheetName}". ` +
        "Make sure `DEV_SPREADSHEET_ID` is correct and the spreadsheet is " +
        "accessible"
    );
  }
  return JSON.parse(text.slice(start, end + 1)) as GvizResponse;
}

function formatGvizCell(cell: GvizCell | null): string {
  if (!cell) return "";
  if (cell.f !== undefined) return cell.f;
  return cell.v == null ? "" : String(cell.v);
}
