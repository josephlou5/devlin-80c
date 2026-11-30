import {
  type CreateEntityRequest,
  type CreateEntityResponse,
  type DeleteEntityRequest,
  type DeleteEntityResponse,
  type EntityKind,
  formatEntityNumberPreview,
  type FreezerDatabase,
  getEntityDeletionPlan,
  GRID_COLS,
  GRID_ROWS,
  normalizeCreateDescendants,
  type NormalizedCreateDescendants,
  normalizeRequestedNumbers,
  type UpdateEntityRequest,
  type UpdateEntityResponse,
} from "../src/lib/types.ts";
import {
  parseDatabase,
  SHEET_NAMES,
  type SheetName,
  type SheetValues,
} from "./parser.ts";

type Spreadsheet = GoogleAppsScript.Spreadsheet.Spreadsheet;
type Sheet = GoogleAppsScript.Spreadsheet.Sheet;

const DARK_MODE_PROPERTY_KEY = "isDarkMode";

interface CellWrite {
  header: string;
  value: string | number;
}

/**
 * Serves the single-file Svelte web app built into `build/index.html`,
 * stamping `class="dark"` onto `<html>` when the user has dark mode saved so
 * the first paint matches their preference without a theme flash.
 */
export function doGet(): GoogleAppsScript.HTML.HtmlOutput {
  const output = HtmlService.createHtmlOutputFromFile("index");
  if (readSavedDarkMode()) {
    output.setContent(
      output
        .getContent()
        .replace('<html lang="en">', '<html lang="en" class="dark">')
    );
  }
  return output
    .setTitle("Freezer Inventory")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

/**
 * Persists whether the accessing user has dark mode enabled in Apps Script
 * `UserProperties`.
 */
export function setDarkMode(isDark: unknown): void {
  if (typeof isDark !== "boolean") {
    throw new Error("Invalid dark mode value. Expected a boolean.");
  }
  PropertiesService.getUserProperties().setProperty(
    DARK_MODE_PROPERTY_KEY,
    String(isDark)
  );
}

/**
 * Reads all five `DB_*` sheets from the active spreadsheet and returns the
 * normalized database payload for the frontend viewer.
 */
export function getDatabase(): FreezerDatabase {
  const ss = getActiveSpreadsheetOrThrow();

  const sheetValues = {} as SheetValues;
  for (const sheetName of SHEET_NAMES) {
    sheetValues[sheetName] = readDisplayValues(ss, sheetName);
  }

  return parseDatabase(ss.getName(), ss.getUrl(), sheetValues, {
    skipFormulaRow: true,
  });
}

/**
 * Appends one or more new entity rows to the corresponding `DB_*` sheet with
 * the requested entity numbers, leaving formula-generated (`ID`) and extra
 * columns untouched, then returns the created IDs and refreshed database. If
 * any requested number already exists, returns a structured duplicate-number
 * rejection along with the refreshed database.
 */
export function createEntity(
  request: CreateEntityRequest
): CreateEntityResponse {
  if (!request || typeof request !== "object") {
    throw new Error("Invalid createEntity request.");
  }

  const lock = LockService.getDocumentLock();
  lock.waitLock(30_000);
  try {
    const ss = getActiveSpreadsheetOrThrow();
    const result = writeNewEntityRows(ss, request);
    const database = getDatabase();
    if (!result.ok) {
      return {
        ok: false,
        reason: "duplicate_number",
        error: result.error,
        database,
      };
    }
    return {
      ok: true,
      createdIds: result.createdIds,
      createdNumbers: result.createdNumbers,
      database,
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Updates editable fields on an existing freezer or box row in the bound
 * spreadsheet without touching formula-generated (`ID`), key, or extra columns,
 * then returns the refreshed database.
 */
export function updateEntity(
  request: UpdateEntityRequest
): UpdateEntityResponse {
  if (!request || typeof request !== "object") {
    throw new Error("Invalid updateEntity request.");
  }

  const lock = LockService.getDocumentLock();
  lock.waitLock(30_000);
  try {
    const ss = getActiveSpreadsheetOrThrow();
    applyEntityUpdate(ss, request);
    const database = getDatabase();
    return { database };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Deletes an entity and all of its descendant rows from the bound spreadsheet,
 * only if every affected box is empty of content, then returns the refreshed
 * database.
 */
export function deleteEntity(
  request: DeleteEntityRequest
): DeleteEntityResponse {
  if (!request || typeof request !== "object") {
    throw new Error("Invalid deleteEntity request.");
  }

  const lock = LockService.getDocumentLock();
  lock.waitLock(30_000);
  try {
    const ss = getActiveSpreadsheetOrThrow();
    applyEntityDelete(ss, request);
    const database = getDatabase();
    return { database };
  } finally {
    lock.releaseLock();
  }
}

function readSavedDarkMode(): boolean {
  try {
    return (
      PropertiesService.getUserProperties().getProperty(
        DARK_MODE_PROPERTY_KEY
      ) === "true"
    );
  } catch {
    // Default to light mode if user properties are unavailable.
    return false;
  }
}

function getActiveSpreadsheetOrThrow(): Spreadsheet {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error("No active spreadsheet is bound to this Apps Script.");
  }
  return ss;
}

type WriteNewEntityResult =
  | { ok: true; createdIds: string[]; createdNumbers: number[] }
  | { ok: false; error: string };

function formatDuplicateNumbersError(
  singular: string,
  plural: string,
  locationClause: string,
  conflicts: readonly number[]
): string {
  if (conflicts.length === 1) {
    return (
      `${singular} ${conflicts[0]} already exists${locationClause}. ` +
      "Choose a different number."
    );
  }
  const preview = formatEntityNumberPreview(conflicts);
  return (
    `${plural} ${preview} already exist${locationClause}. ` +
    "Review the updated numbers and try again."
  );
}

function writeNewEntityRows(
  ss: Spreadsheet,
  request: CreateEntityRequest
): WriteNewEntityResult {
  switch (request.kind) {
    case "freezer": {
      const requestedNumber = validateRequestedNumber(
        request.number,
        "Freezer"
      );
      const descendants = normalizeCreateDescendants(
        "freezer",
        request.descendants
      );
      const sheet = getSheetOrThrow(ss, "DB_Freezers");
      const values = sheet.getDataRange().getDisplayValues();
      const headers = buildHeaderIndex("DB_Freezers", values, [
        "ID",
        "Freezer Name",
        "Freezer Number",
      ]);
      const numberCol = getHeaderCol(headers, "Freezer Number");
      const existing = collectExistingNumbersInRows(values, numberCol);
      if (existing.has(requestedNumber)) {
        return {
          ok: false,
          error: formatDuplicateNumbersError("Freezer", "Freezers", "", [
            requestedNumber,
          ]),
        };
      }
      const writes: CellWrite[] = [
        { header: "Freezer Name", value: (request.name ?? "").trim() },
        { header: "Freezer Number", value: requestedNumber },
      ];
      const createdIds = appendEntityRows(
        sheet,
        "DB_Freezers",
        values,
        headers,
        [getHeaderCol(headers, "ID"), numberCol],
        [writes]
      );
      populateDescendants(ss, "freezer", createdIds, descendants);
      return { ok: true, createdIds, createdNumbers: [requestedNumber] };
    }

    case "shelf": {
      const freezerId = (request.freezerId ?? "").trim();
      assertParentExists(ss, "DB_Freezers", freezerId, "Freezer");
      const requestedNumbers = normalizeRequestedNumbers(
        request.numbers,
        "Shelf"
      );
      const descendants = normalizeCreateDescendants(
        "shelf",
        request.descendants,
        requestedNumbers.length
      );

      const sheet = getSheetOrThrow(ss, "DB_Shelves");
      const values = sheet.getDataRange().getDisplayValues();
      const headers = buildHeaderIndex("DB_Shelves", values, [
        "ID",
        "Freezer ID",
        "Shelf Number",
      ]);
      const parentCol = getHeaderCol(headers, "Freezer ID");
      const numberCol = getHeaderCol(headers, "Shelf Number");
      const existing = collectExistingNumbersInRows(values, numberCol, {
        col: parentCol,
        value: freezerId,
      });
      const conflicts = requestedNumbers.filter((num) => existing.has(num));
      if (conflicts.length > 0) {
        return {
          ok: false,
          error: formatDuplicateNumbersError(
            "Shelf",
            "Shelves",
            " in this freezer",
            conflicts
          ),
        };
      }
      const rows: CellWrite[][] = requestedNumbers.map((num) => [
        { header: "Freezer ID", value: freezerId },
        { header: "Shelf Number", value: num },
      ]);
      const createdIds = appendEntityRows(
        sheet,
        "DB_Shelves",
        values,
        headers,
        [getHeaderCol(headers, "ID"), parentCol, numberCol],
        rows
      );
      populateDescendants(ss, "shelf", createdIds, descendants);
      return { ok: true, createdIds, createdNumbers: requestedNumbers };
    }

    case "rack": {
      const shelfId = (request.shelfId ?? "").trim();
      assertParentExists(ss, "DB_Shelves", shelfId, "Shelf");
      const requestedNumbers = normalizeRequestedNumbers(
        request.numbers,
        "Rack"
      );
      const descendants = normalizeCreateDescendants(
        "rack",
        request.descendants,
        requestedNumbers.length
      );

      const sheet = getSheetOrThrow(ss, "DB_Racks");
      const values = sheet.getDataRange().getDisplayValues();
      const headers = buildHeaderIndex("DB_Racks", values, [
        "ID",
        "Shelf ID",
        "Rack Number",
      ]);
      const parentCol = getHeaderCol(headers, "Shelf ID");
      const numberCol = getHeaderCol(headers, "Rack Number");
      const existing = collectExistingNumbersInRows(values, numberCol, {
        col: parentCol,
        value: shelfId,
      });
      const conflicts = requestedNumbers.filter((num) => existing.has(num));
      if (conflicts.length > 0) {
        return {
          ok: false,
          error: formatDuplicateNumbersError(
            "Rack",
            "Racks",
            " on this shelf",
            conflicts
          ),
        };
      }
      const rows: CellWrite[][] = requestedNumbers.map((num) => [
        { header: "Shelf ID", value: shelfId },
        { header: "Rack Number", value: num },
      ]);
      const createdIds = appendEntityRows(
        sheet,
        "DB_Racks",
        values,
        headers,
        [getHeaderCol(headers, "ID"), parentCol, numberCol],
        rows
      );
      populateDescendants(ss, "rack", createdIds, descendants);
      return { ok: true, createdIds, createdNumbers: requestedNumbers };
    }

    case "drawer": {
      const rackId = (request.rackId ?? "").trim();
      assertParentExists(ss, "DB_Racks", rackId, "Rack");
      const requestedNumbers = normalizeRequestedNumbers(
        request.numbers,
        "Drawer"
      );
      const descendants = normalizeCreateDescendants(
        "drawer",
        request.descendants,
        requestedNumbers.length
      );

      const sheet = getSheetOrThrow(ss, "DB_Drawers");
      const values = sheet.getDataRange().getDisplayValues();
      const headers = buildHeaderIndex("DB_Drawers", values, [
        "ID",
        "Rack ID",
        "Drawer Number",
      ]);
      const parentCol = getHeaderCol(headers, "Rack ID");
      const numberCol = getHeaderCol(headers, "Drawer Number");
      const existing = collectExistingNumbersInRows(values, numberCol, {
        col: parentCol,
        value: rackId,
      });
      const conflicts = requestedNumbers.filter((num) => existing.has(num));
      if (conflicts.length > 0) {
        return {
          ok: false,
          error: formatDuplicateNumbersError(
            "Drawer",
            "Drawers",
            " in this rack",
            conflicts
          ),
        };
      }
      const rows: CellWrite[][] = requestedNumbers.map((num) => [
        { header: "Rack ID", value: rackId },
        { header: "Drawer Number", value: num },
      ]);
      const createdIds = appendEntityRows(
        sheet,
        "DB_Drawers",
        values,
        headers,
        [getHeaderCol(headers, "ID"), parentCol, numberCol],
        rows
      );
      populateDescendants(ss, "drawer", createdIds, descendants);
      return { ok: true, createdIds, createdNumbers: requestedNumbers };
    }

    case "box": {
      const drawerId = (request.drawerId ?? "").trim();
      assertParentExists(ss, "DB_Drawers", drawerId, "Drawer");
      const requestedNumbers = normalizeRequestedNumbers(
        request.numbers,
        "Box"
      );

      const owner = (request.owner ?? "").trim();
      const boxName = (request.name ?? "").trim();
      const categories = normalizeCategories(request.categories ?? []);
      const joinedCategories = categories.join("\n");
      const notes = (request.notes ?? "").trim();
      const override = (request.override ?? "").trim();

      const sheet = getSheetOrThrow(ss, "DB_Boxes");
      const values = sheet.getDataRange().getDisplayValues();
      const headers = buildHeaderIndex("DB_Boxes", values, [
        "ID",
        "Drawer ID",
        "Box Number",
        "Box Name",
        "Owner",
        "Categories",
        "Notes",
        "Override",
      ]);
      const parentCol = getHeaderCol(headers, "Drawer ID");
      const numberCol = getHeaderCol(headers, "Box Number");
      const existing = collectExistingNumbersInRows(values, numberCol, {
        col: parentCol,
        value: drawerId,
      });
      const conflicts = requestedNumbers.filter((num) => existing.has(num));
      if (conflicts.length > 0) {
        return {
          ok: false,
          error: formatDuplicateNumbersError(
            "Box",
            "Boxes",
            " in this drawer",
            conflicts
          ),
        };
      }
      const rows: CellWrite[][] = requestedNumbers.map((num) => [
        { header: "Drawer ID", value: drawerId },
        { header: "Box Number", value: num },
        { header: "Box Name", value: boxName },
        { header: "Owner", value: owner },
        { header: "Categories", value: joinedCategories },
        { header: "Notes", value: notes },
        { header: "Override", value: override },
      ]);
      const createdIds = appendEntityRows(
        sheet,
        "DB_Boxes",
        values,
        headers,
        [getHeaderCol(headers, "ID"), parentCol, numberCol],
        rows
      );
      return { ok: true, createdIds, createdNumbers: requestedNumbers };
    }

    default: {
      const exhaustiveCheck: never = request;
      throw new Error(`Unsupported entity kind: ${String(exhaustiveCheck)}`);
    }
  }
}

function getSheetOrThrow(ss: Spreadsheet, sheetName: SheetName): Sheet {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw new Error(`Missing required sheet "${sheetName}".`);
  }
  return sheet;
}

function buildHeaderIndex(
  sheetName: SheetName,
  values: string[][],
  requiredHeaders: readonly string[]
): Map<string, number> {
  if (values.length === 0) {
    throw new Error(`Sheet "${sheetName}" is empty (missing header row).`);
  }

  const headerIndex = new Map<string, number>();
  values[0].forEach((rawHeader, index) => {
    const header = rawHeader.trim();
    if (header && !headerIndex.has(header)) {
      headerIndex.set(header, index);
    }
  });

  const missing = requiredHeaders.filter((header) => !headerIndex.has(header));
  if (missing.length > 0) {
    throw new Error(
      `Sheet "${sheetName}" is missing required header(s): ` +
        `${missing.join(", ")}.`
    );
  }

  return headerIndex;
}

function getHeaderCol(headers: Map<string, number>, header: string): number {
  const col = headers.get(header);
  if (col === undefined) {
    throw new Error(`Missing header column "${header}".`);
  }
  return col;
}

function assertParentExists(
  ss: Spreadsheet,
  parentSheetName: SheetName,
  parentId: string,
  parentLabel: string
): void {
  if (!parentId) {
    throw new Error(`${parentLabel} ID is required.`);
  }
  const sheet = getSheetOrThrow(ss, parentSheetName);
  const values = sheet.getDataRange().getDisplayValues();
  const headers = buildHeaderIndex(parentSheetName, values, ["ID"]);
  const idCol = getHeaderCol(headers, "ID");
  for (let i = 2; i < values.length; i++) {
    if ((values[i][idCol] ?? "").trim() === parentId) {
      return;
    }
  }
  throw new Error(`${parentLabel} "${parentId}" was not found.`);
}

function validateRequestedNumber(
  rawNumber: unknown,
  entityLabel: string
): number {
  if (
    typeof rawNumber !== "number" ||
    !Number.isInteger(rawNumber) ||
    rawNumber < 1
  ) {
    throw new Error(`${entityLabel} number must be a positive integer.`);
  }
  return rawNumber;
}

function collectExistingNumbersInRows(
  values: string[][],
  numberCol: number,
  parentFilter?: { col: number; value: string }
): Set<number> {
  const existing = new Set<number>();
  for (let i = 2; i < values.length; i++) {
    const row = values[i];
    if (
      parentFilter &&
      (row[parentFilter.col] ?? "").trim() !== parentFilter.value
    ) {
      continue;
    }
    const rawNum = (row[numberCol] ?? "").trim();
    if (!rawNum) continue;
    const parsed = Number(rawNum);
    if (Number.isInteger(parsed)) {
      existing.add(parsed);
    }
  }
  return existing;
}

function findNextAppendRow(
  values: string[][],
  trackedCols: readonly number[]
): number {
  // Row 1 (index 0) is headers and Row 2 (index 1) is formulas; data starts at
  // Row 3 (index 2). Never overwrite Row 1 or Row 2.
  let lastDataRowIndex = 1;
  for (let i = 2; i < values.length; i++) {
    const row = values[i];
    const hasData = trackedCols.some(
      (col) => (row[col] ?? "").trim().length > 0
    );
    if (hasData) {
      lastDataRowIndex = i;
    }
  }
  return lastDataRowIndex + 2;
}

function populateDescendants(
  ss: Spreadsheet,
  rootKind: EntityKind,
  rootIds: readonly string[],
  descendants: NormalizedCreateDescendants
): void {
  let shelfIds = rootKind === "shelf" ? [...rootIds] : [];
  if (rootKind === "freezer" && descendants.shelves > 0) {
    shelfIds = appendChildNumberRows(
      ss,
      "DB_Shelves",
      "Freezer ID",
      "Shelf Number",
      rootIds,
      descendants.shelves
    );
  }

  let rackIds = rootKind === "rack" ? [...rootIds] : [];
  if (shelfIds.length > 0 && descendants.racksPerShelf > 0) {
    rackIds = appendChildNumberRows(
      ss,
      "DB_Racks",
      "Shelf ID",
      "Rack Number",
      shelfIds,
      descendants.racksPerShelf
    );
  }

  let drawerIds = rootKind === "drawer" ? [...rootIds] : [];
  if (rackIds.length > 0 && descendants.drawersPerRack > 0) {
    drawerIds = appendChildNumberRows(
      ss,
      "DB_Drawers",
      "Rack ID",
      "Drawer Number",
      rackIds,
      descendants.drawersPerRack
    );
  }

  if (drawerIds.length > 0 && descendants.boxesPerDrawer > 0) {
    appendChildNumberRows(
      ss,
      "DB_Boxes",
      "Drawer ID",
      "Box Number",
      drawerIds,
      descendants.boxesPerDrawer
    );
  }
}

function appendChildNumberRows(
  ss: Spreadsheet,
  sheetName: SheetName,
  parentHeader: string,
  numberHeader: string,
  parentIds: readonly string[],
  countPerParent: number
): string[] {
  if (parentIds.length === 0 || countPerParent <= 0) return [];

  const sheet = getSheetOrThrow(ss, sheetName);
  const values = sheet.getDataRange().getDisplayValues();
  const headers = buildHeaderIndex(sheetName, values, [
    "ID",
    parentHeader,
    numberHeader,
  ]);
  const parentCol = getHeaderCol(headers, parentHeader);
  const numberCol = getHeaderCol(headers, numberHeader);

  const rows: CellWrite[][] = [];
  for (const parentId of parentIds) {
    for (let num = 1; num <= countPerParent; num++) {
      rows.push([
        { header: parentHeader, value: parentId },
        { header: numberHeader, value: num },
      ]);
    }
  }

  return appendEntityRows(
    sheet,
    sheetName,
    values,
    headers,
    [getHeaderCol(headers, "ID"), parentCol, numberCol],
    rows
  );
}

/**
 * Appends one or more entity rows to `sheet`, batching contiguous writable
 * columns into `setValues` calls while leaving formula (`ID`) and extra columns
 * untouched, then returns all formula-generated `ID` values.
 */
function appendEntityRows(
  sheet: Sheet,
  sheetName: SheetName,
  values: string[][],
  headers: Map<string, number>,
  trackedCols: readonly number[],
  rows: ReadonlyArray<readonly CellWrite[]>
): string[] {
  if (rows.length === 0) return [];

  const startRow = findNextAppendRow(values, trackedCols);
  const lastRow = startRow + rows.length - 1;
  const maxRows = sheet.getMaxRows();
  if (lastRow > maxRows) {
    sheet.insertRowsAfter(maxRows, lastRow - maxRows);
  }

  const writableCols = new Set<number>();
  const rowMaps = rows.map((row) => {
    const map = new Map<number, string | number>();
    for (const write of row) {
      if (write.value === "") continue;
      const col = getHeaderCol(headers, write.header);
      writableCols.add(col);
      map.set(col, write.value);
    }
    return map;
  });

  const sortedCols = Array.from(writableCols).sort((a, b) => a - b);
  let runStart = 0;
  while (runStart < sortedCols.length) {
    let runEnd = runStart;
    while (
      runEnd + 1 < sortedCols.length &&
      sortedCols[runEnd + 1] === sortedCols[runEnd] + 1
    ) {
      runEnd += 1;
    }
    const runCols = sortedCols.slice(runStart, runEnd + 1);
    const startCol = runCols[0] + 1;
    const matrix = rowMaps.map((rowMap) =>
      runCols.map((col) => rowMap.get(col) ?? "")
    );
    sheet
      .getRange(startRow, startCol, rows.length, runCols.length)
      .setValues(matrix);
    runStart = runEnd + 1;
  }

  SpreadsheetApp.flush();

  const idCol = getHeaderCol(headers, "ID");
  const idValues = sheet
    .getRange(startRow, idCol + 1, rows.length, 1)
    .getDisplayValues();
  const createdIds: string[] = [];
  for (let i = 0; i < idValues.length; i++) {
    const createdId = (idValues[i][0] ?? "").trim();
    if (!createdId) {
      throw new Error(
        `Row ${startRow + i} was added to "${sheetName}", ` +
          'but its formula-generated "ID" cell stayed empty.'
      );
    }
    createdIds.push(createdId);
  }
  return createdIds;
}

function normalizeCategories(categories: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of categories) {
    const cleaned = raw.replace(/[\r\n]+/g, " ").trim();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
  }
  result.sort((a, b) => a.localeCompare(b));
  return result;
}

function applyEntityUpdate(
  ss: Spreadsheet,
  request: UpdateEntityRequest
): void {
  switch (request.kind) {
    case "freezer": {
      const id = (request.id ?? "").trim();
      if (!id) throw new Error("Freezer ID is required.");

      const sheet = getSheetOrThrow(ss, "DB_Freezers");
      const values = sheet.getDataRange().getDisplayValues();
      const headers = buildHeaderIndex("DB_Freezers", values, [
        "ID",
        "Freezer Name",
      ]);
      const rowIndex = findRowIndexById(values, headers, id, "Freezer");
      writeChangedTextCells(sheet, rowIndex + 1, values[rowIndex], headers, [
        { header: "Freezer Name", value: (request.name ?? "").trim() },
      ]);
      SpreadsheetApp.flush();
      return;
    }

    case "box": {
      const id = (request.id ?? "").trim();
      if (!id) throw new Error("Box ID is required.");

      const owner = (request.owner ?? "").trim();

      const normalizedGrid = validateAndNormalizeGrid(request.grid);
      const categories = normalizeCategories(request.categories ?? []);
      const requiredHeaders = [
        "ID",
        "Box Name",
        "Owner",
        "Categories",
        "Notes",
        "Override",
      ];
      for (const rowLetter of GRID_ROWS) {
        for (const col of GRID_COLS) {
          requiredHeaders.push(`${rowLetter}${col}`);
        }
      }

      const sheet = getSheetOrThrow(ss, "DB_Boxes");
      const values = sheet.getDataRange().getDisplayValues();
      const headers = buildHeaderIndex("DB_Boxes", values, requiredHeaders);
      const rowIndex = findRowIndexById(values, headers, id, "Box");

      const updates: Array<{ header: string; value: string }> = [
        { header: "Box Name", value: (request.name ?? "").trim() },
        { header: "Owner", value: owner },
        { header: "Categories", value: categories.join("\n") },
        { header: "Notes", value: (request.notes ?? "").trim() },
        { header: "Override", value: (request.override ?? "").trim() },
      ];
      for (let r = 0; r < GRID_ROWS.length; r++) {
        for (let c = 0; c < GRID_COLS.length; c++) {
          updates.push({
            header: `${GRID_ROWS[r]}${GRID_COLS[c]}`,
            value: normalizedGrid[r][c],
          });
        }
      }

      writeChangedTextCells(
        sheet,
        rowIndex + 1,
        values[rowIndex],
        headers,
        updates
      );
      SpreadsheetApp.flush();
      return;
    }

    case "box-override": {
      const id = (request.id ?? "").trim();
      if (!id) throw new Error("Box ID is required.");

      const sheet = getSheetOrThrow(ss, "DB_Boxes");
      const values = sheet.getDataRange().getDisplayValues();
      const headers = buildHeaderIndex("DB_Boxes", values, ["ID", "Override"]);
      const rowIndex = findRowIndexById(values, headers, id, "Box");
      writeChangedTextCells(sheet, rowIndex + 1, values[rowIndex], headers, [
        { header: "Override", value: (request.override ?? "").trim() },
      ]);
      SpreadsheetApp.flush();
      return;
    }

    case "box-cell": {
      const id = (request.id ?? "").trim();
      if (!id) throw new Error("Box ID is required.");

      const cellKey = validateGridCellKey(request.cellKey);
      const sheet = getSheetOrThrow(ss, "DB_Boxes");
      const values = sheet.getDataRange().getDisplayValues();
      const headers = buildHeaderIndex("DB_Boxes", values, ["ID", cellKey]);
      const rowIndex = findRowIndexById(values, headers, id, "Box");
      writeChangedTextCells(sheet, rowIndex + 1, values[rowIndex], headers, [
        { header: cellKey, value: (request.value ?? "").trim() },
      ]);
      SpreadsheetApp.flush();
      return;
    }

    default: {
      const exhaustiveCheck: never = request;
      throw new Error(`Unsupported entity kind: ${String(exhaustiveCheck)}`);
    }
  }
}

function findRowIndexById(
  values: string[][],
  headers: Map<string, number>,
  id: string,
  entityLabel: string
): number {
  const idCol = getHeaderCol(headers, "ID");
  // Row 1 (index 0) is headers and Row 2 (index 1) is formulas; data starts at
  // Row 3 (index 2).
  for (let i = 2; i < values.length; i++) {
    if ((values[i][idCol] ?? "").trim() === id) {
      return i;
    }
  }
  throw new Error(`${entityLabel} "${id}" was not found.`);
}

function validateGridCellKey(rawKey: unknown): string {
  const cellKey = typeof rawKey === "string" ? rawKey.trim() : "";
  const rowLetter = cellKey[0];
  const colNumber = Number(cellKey.slice(1));
  const isValidRow = (GRID_ROWS as readonly string[]).includes(rowLetter);
  const isValidCol =
    Number.isInteger(colNumber) &&
    (GRID_COLS as readonly number[]).includes(colNumber);
  if (!isValidRow || !isValidCol || cellKey !== `${rowLetter}${colNumber}`) {
    throw new Error(`Invalid grid cell "${cellKey}".`);
  }
  return cellKey;
}

function validateAndNormalizeGrid(grid: unknown): string[][] {
  if (!Array.isArray(grid) || grid.length !== GRID_ROWS.length) {
    throw new Error("Box grid must be a 9x9 matrix.");
  }
  const normalized: string[][] = [];
  for (const row of grid) {
    if (!Array.isArray(row) || row.length !== GRID_COLS.length) {
      throw new Error("Box grid must be a 9x9 matrix.");
    }
    normalized.push(
      row.map((cell) => (typeof cell === "string" ? cell.trim() : ""))
    );
  }
  return normalized;
}

/**
 * Writes only changed writable text cells on `targetRow`, batching contiguous
 * columns into single `setValues` calls while leaving formula and extra columns
 * completely untouched.
 */
function writeChangedTextCells(
  sheet: Sheet,
  targetRow: number,
  currentRow: string[],
  headers: Map<string, number>,
  updates: ReadonlyArray<{ header: string; value: string }>
): void {
  const changed: Array<{ colIndex: number; value: string }> = [];
  for (const update of updates) {
    const colIndex = getHeaderCol(headers, update.header);
    const existing = currentRow[colIndex] ?? "";
    if (update.value === existing) continue;
    changed.push({ colIndex, value: update.value });
  }
  if (changed.length === 0) return;

  changed.sort((a, b) => a.colIndex - b.colIndex);

  let runStart = 0;
  while (runStart < changed.length) {
    let runEnd = runStart;
    while (
      runEnd + 1 < changed.length &&
      changed[runEnd + 1].colIndex === changed[runEnd].colIndex + 1
    ) {
      runEnd += 1;
    }
    const run = changed.slice(runStart, runEnd + 1);
    const startCol = run[0].colIndex + 1;
    const range = sheet.getRange(targetRow, startCol, 1, run.length);
    range.setValues([run.map((entry) => entry.value)]);
    runStart = runEnd + 1;
  }
}

function applyEntityDelete(
  ss: Spreadsheet,
  request: DeleteEntityRequest
): void {
  const id = (request.id ?? "").trim();
  if (!id) {
    throw new Error("Entity ID is required.");
  }

  const currentDb = getDatabase();
  assertEntityExistsInDatabase(currentDb, request.kind, id);

  const plan = getEntityDeletionPlan(currentDb, request.kind, id);
  if (plan.nonEmptyBoxIds.length > 0) {
    if (request.kind === "box") {
      throw new Error(
        "Cannot delete a non-empty box. Clear its contents first."
      );
    }
    const count = plan.nonEmptyBoxIds.length;
    throw new Error(
      `Cannot delete ${request.kind} "${id}" because ${count} ` +
        `${count === 1 ? "box still contains" : "boxes still contain"} ` +
        "content."
    );
  }

  // Delete children before parents so no sheet transiently references a removed
  // parent row.
  deleteRowsByIds(ss, "DB_Boxes", plan.boxIds);
  deleteRowsByIds(ss, "DB_Drawers", plan.drawerIds);
  deleteRowsByIds(ss, "DB_Racks", plan.rackIds);
  deleteRowsByIds(ss, "DB_Shelves", plan.shelfIds);
  deleteRowsByIds(ss, "DB_Freezers", plan.freezerIds);
  SpreadsheetApp.flush();
}

function assertEntityExistsInDatabase(
  database: FreezerDatabase,
  kind: EntityKind,
  id: string
): void {
  const exists =
    kind === "freezer"
      ? database.freezers.some((f) => f.id === id)
      : kind === "shelf"
        ? database.shelves.some((s) => s.id === id)
        : kind === "rack"
          ? database.racks.some((r) => r.id === id)
          : kind === "drawer"
            ? database.drawers.some((d) => d.id === id)
            : kind === "box"
              ? database.boxes.some((b) => b.id === id)
              : false;
  if (!exists) {
    throw new Error(`Entity "${id}" (${kind}) was not found.`);
  }
}

function deleteRowsByIds(
  ss: Spreadsheet,
  sheetName: SheetName,
  idsToDelete: readonly string[]
): void {
  if (idsToDelete.length === 0) return;

  const idSet = new Set(idsToDelete);
  const sheet = getSheetOrThrow(ss, sheetName);
  const values = sheet.getDataRange().getDisplayValues();
  const headers = buildHeaderIndex(sheetName, values, ["ID"]);
  const idCol = getHeaderCol(headers, "ID");

  // Row 1 (index 0) is headers and Row 2 (index 1) is formulas; data starts at
  // Row 3 (index 2). Never delete Row 1 or Row 2.
  const rowsToDelete: number[] = [];
  for (let i = 2; i < values.length; i++) {
    const rowId = (values[i][idCol] ?? "").trim();
    if (rowId && idSet.has(rowId)) {
      rowsToDelete.push(i + 1);
    }
  }
  if (rowsToDelete.length === 0) return;

  // Keep at least one data row slot (row 3) in the sheet so Row 2 open-ended
  // array formulas referencing row 3 do not collapse to `#REF!`.
  const remainingRowsAfterDelete = sheet.getMaxRows() - rowsToDelete.length;
  if (remainingRowsAfterDelete < 3) {
    sheet.insertRowsAfter(sheet.getMaxRows(), 3 - remainingRowsAfterDelete);
  }

  // Delete contiguous runs from bottom to top so earlier row numbers never
  // shift before they are removed.
  rowsToDelete.sort((a, b) => b - a);
  let idx = 0;
  while (idx < rowsToDelete.length) {
    let endIdx = idx;
    while (
      endIdx + 1 < rowsToDelete.length &&
      rowsToDelete[endIdx + 1] === rowsToDelete[endIdx] - 1
    ) {
      endIdx += 1;
    }
    const startRow = rowsToDelete[endIdx];
    const count = endIdx - idx + 1;
    sheet.deleteRows(startRow, count);
    idx = endIdx + 1;
  }
}

function readDisplayValues(ss: Spreadsheet, sheetName: SheetName): string[][] {
  const sheet = getSheetOrThrow(ss, sheetName);

  // Use display values so dates and numbers serialize cleanly over
  // `google.script.run` as plain strings.
  return sheet.getDataRange().getDisplayValues();
}
