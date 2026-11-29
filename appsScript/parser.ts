import {
  type Box,
  type Drawer,
  type Freezer,
  type FreezerDatabase,
  GRID_COLS,
  GRID_ROWS,
  type Rack,
  type Shelf,
} from "../src/lib/types.ts";

export const SHEET_NAMES = [
  "DB_Freezers",
  "DB_Shelves",
  "DB_Racks",
  "DB_Drawers",
  "DB_Boxes",
] as const;

export type SheetName = (typeof SHEET_NAMES)[number];
export type SheetValues = Record<SheetName, string[][]>;

export interface ParseDatabaseOptions {
  /**
   * When true, skips row 2 (the sheet formula row) explicitly before scanning
   * rows. Set false for `gviz` CSV responses, which may omit a completely blank
   * row 2; rows with an empty `ID` are always ignored either way.
   */
  skipFormulaRow: boolean;
}

interface ParsedSheetTable {
  headerIndex: Map<string, number>;
  rows: string[][];
}

/**
 * Parses raw display-value matrices for all five `DB_*` sheets into a
 * normalized `FreezerDatabase`.
 */
export function parseDatabase(
  spreadsheetName: string,
  spreadsheetUrl: string,
  sheetValues: SheetValues,
  options: ParseDatabaseOptions
): FreezerDatabase {
  const freezersTable = parseSheetTable(
    "DB_Freezers",
    sheetValues.DB_Freezers,
    ["ID", "Freezer Name", "Freezer Number"],
    options.skipFormulaRow
  );
  const freezers: Freezer[] = [];
  for (const row of freezersTable.rows) {
    const id = getCell(row, freezersTable.headerIndex, "ID").trim();
    if (!id) continue;
    freezers.push({
      id,
      name: getCell(row, freezersTable.headerIndex, "Freezer Name").trim(),
      number: parseEntityNumber(
        getCell(row, freezersTable.headerIndex, "Freezer Number")
      ),
    });
  }
  freezers.sort(compareByNumberThenId);

  const shelvesTable = parseSheetTable(
    "DB_Shelves",
    sheetValues.DB_Shelves,
    ["ID", "Freezer ID", "Shelf Number"],
    options.skipFormulaRow
  );
  const shelves: Shelf[] = [];
  for (const row of shelvesTable.rows) {
    const id = getCell(row, shelvesTable.headerIndex, "ID").trim();
    if (!id) continue;
    shelves.push({
      id,
      freezerId: getCell(row, shelvesTable.headerIndex, "Freezer ID").trim(),
      number: parseEntityNumber(
        getCell(row, shelvesTable.headerIndex, "Shelf Number")
      ),
    });
  }
  shelves.sort(compareByNumberThenId);

  const racksTable = parseSheetTable(
    "DB_Racks",
    sheetValues.DB_Racks,
    ["ID", "Shelf ID", "Rack Number"],
    options.skipFormulaRow
  );
  const racks: Rack[] = [];
  for (const row of racksTable.rows) {
    const id = getCell(row, racksTable.headerIndex, "ID").trim();
    if (!id) continue;
    racks.push({
      id,
      shelfId: getCell(row, racksTable.headerIndex, "Shelf ID").trim(),
      number: parseEntityNumber(
        getCell(row, racksTable.headerIndex, "Rack Number")
      ),
    });
  }
  racks.sort(compareByNumberThenId);

  const drawersTable = parseSheetTable(
    "DB_Drawers",
    sheetValues.DB_Drawers,
    ["ID", "Rack ID", "Drawer Number"],
    options.skipFormulaRow
  );
  const drawers: Drawer[] = [];
  for (const row of drawersTable.rows) {
    const id = getCell(row, drawersTable.headerIndex, "ID").trim();
    if (!id) continue;
    drawers.push({
      id,
      rackId: getCell(row, drawersTable.headerIndex, "Rack ID").trim(),
      number: parseEntityNumber(
        getCell(row, drawersTable.headerIndex, "Drawer Number")
      ),
    });
  }
  drawers.sort(compareByNumberThenId);

  const requiredBoxHeaders = [
    "ID",
    "Drawer ID",
    "Box Number",
    "Box Name",
    "Owner",
    "Categories",
    "Notes",
    "Override",
  ];
  for (const rowLetter of GRID_ROWS) {
    for (const col of GRID_COLS) {
      requiredBoxHeaders.push(`${rowLetter}${col}`);
    }
  }
  const boxesTable = parseSheetTable(
    "DB_Boxes",
    sheetValues.DB_Boxes,
    requiredBoxHeaders,
    options.skipFormulaRow
  );
  const boxes: Box[] = [];
  const categoriesSet = new Set<string>();
  for (const row of boxesTable.rows) {
    const id = getCell(row, boxesTable.headerIndex, "ID").trim();
    if (!id) continue;

    const rawCategories = getCell(row, boxesTable.headerIndex, "Categories");
    const boxCategories = Array.from(
      new Set(
        rawCategories
          .split("\n")
          .map((entry) => entry.trim())
          .filter((x) => !!x)
      )
    ).sort((a, b) => a.localeCompare(b));
    for (const category of boxCategories) {
      categoriesSet.add(category);
    }

    const grid: string[][] = GRID_ROWS.map((rowLetter) =>
      GRID_COLS.map((col) =>
        getCell(row, boxesTable.headerIndex, `${rowLetter}${col}`)
      )
    );

    boxes.push({
      id,
      drawerId: getCell(row, boxesTable.headerIndex, "Drawer ID").trim(),
      number: parseEntityNumber(
        getCell(row, boxesTable.headerIndex, "Box Number")
      ),
      name: getCell(row, boxesTable.headerIndex, "Box Name").trim(),
      owner: getCell(row, boxesTable.headerIndex, "Owner").trim(),
      categories: boxCategories,
      notes: getCell(row, boxesTable.headerIndex, "Notes"),
      override: getCell(row, boxesTable.headerIndex, "Override"),
      grid,
    });
  }
  boxes.sort(compareByNumberThenId);

  const categories = [...categoriesSet].sort((a, b) => a.localeCompare(b));

  return {
    spreadsheetName,
    spreadsheetUrl,
    categories,
    freezers,
    shelves,
    racks,
    drawers,
    boxes,
  };
}

function parseSheetTable(
  sheetName: SheetName,
  values: string[][],
  requiredHeaders: readonly string[],
  skipFormulaRow: boolean
): ParsedSheetTable {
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

  return {
    headerIndex,
    rows: values.slice(skipFormulaRow ? 2 : 1),
  };
}

function getCell(
  row: string[],
  headerIndex: Map<string, number>,
  header: string
): string {
  const col = headerIndex.get(header);
  return col === undefined ? "" : (row[col] ?? "");
}

function parseEntityNumber(raw: string): number {
  const parsed = Number(raw.trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

function compareByNumberThenId(
  a: { number: number; id: string },
  b: { number: number; id: string }
): number {
  if (a.number !== b.number) return a.number - b.number;
  return a.id.localeCompare(b.id);
}
