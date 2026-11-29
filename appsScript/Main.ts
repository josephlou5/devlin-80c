import type { FreezerDatabase } from "../src/lib/types.ts";
import {
  parseDatabase,
  SHEET_NAMES,
  type SheetName,
  type SheetValues,
} from "./parser.ts";

/**
 * Serves the single-file Svelte web app built into `build/index.html`.
 */
export function doGet(): GoogleAppsScript.HTML.HtmlOutput {
  return HtmlService.createHtmlOutputFromFile("index")
    .setTitle("Devlin Lab -80ºC Freezers")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

/**
 * Reads all five `DB_*` sheets from the active spreadsheet and returns the
 * normalized database payload for the frontend viewer.
 */
export function getDatabase(): FreezerDatabase {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error("No active spreadsheet is bound to this Apps Script.");
  }

  const sheetValues = {} as SheetValues;
  for (const sheetName of SHEET_NAMES) {
    sheetValues[sheetName] = readDisplayValues(ss, sheetName);
  }

  return parseDatabase(ss.getName(), sheetValues, { skipFormulaRow: true });
}

function readDisplayValues(
  ss: GoogleAppsScript.Spreadsheet.Spreadsheet,
  sheetName: SheetName
): string[][] {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw new Error(`Missing required sheet "${sheetName}".`);
  }

  // Use display values so dates and numbers serialize cleanly over
  // `google.script.run` as plain strings.
  return sheet.getDataRange().getDisplayValues();
}
