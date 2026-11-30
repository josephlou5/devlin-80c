import type { IncomingMessage } from "node:http";

import { loadEnv, type Plugin } from "vite";

import {
  parseDatabase,
  SHEET_NAMES,
  type SheetName,
  type SheetValues,
} from "../appsScript/parser.ts";
import {
  type Box,
  type CreateEntityRequest,
  type CreateEntityResponse,
  type DeleteEntityRequest,
  type DeleteEntityResponse,
  type Drawer,
  type EntityKind,
  formatEntityNumberPreview,
  type Freezer,
  type FreezerDatabase,
  getEntityDeletionPlan,
  GRID_COLS,
  GRID_ROWS,
  normalizeCreateDescendants,
  type NormalizedCreateDescendants,
  normalizeRequestedNumbers,
  type Rack,
  type Shelf,
  type UpdateEntityRequest,
  type UpdateEntityResponse,
} from "../src/lib/types.ts";

const DEV_DATABASE_PATH = "/__dev/database";
const DEV_ENTITIES_PATH = "/__dev/entities";
const DEV_FALLBACK_TITLE = "Freezer Inventory (dev)";
const GVIZ_RESPONSE_PREFIX = "google.visualization.Query.setResponse(";
const MAX_HEAD_SCAN_BYTES = 65_536;

interface DevOverlay {
  freezers: Freezer[];
  shelves: Shelf[];
  racks: Rack[];
  drawers: Drawer[];
  boxes: Box[];
  updatedFreezers: Map<string, { name: string }>;
  updatedBoxes: Map<
    string,
    {
      name: string;
      owner: string;
      categories: string[];
      notes: string;
      override: string;
      grid: string[][];
    }
  >;
  deletedFreezers: Set<string>;
  deletedShelves: Set<string>;
  deletedRacks: Set<string>;
  deletedDrawers: Set<string>;
  deletedBoxes: Set<string>;
}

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
 * link-viewable Google Spreadsheet via Google's `gviz` JSON endpoint, plus an
 * in-memory `/__dev/entities` endpoint for testing entity creation locally.
 *
 * Uses `configureServer`, so none of this code is bundled into
 * `build/index.html`.
 */
export function devSheetsPlugin(): Plugin {
  return {
    name: "dev-sheets-gviz",
    apply: "serve",
    configureServer(server) {
      const devOverlay: DevOverlay = {
        freezers: [],
        shelves: [],
        racks: [],
        drawers: [],
        boxes: [],
        updatedFreezers: new Map(),
        updatedBoxes: new Map(),
        deletedFreezers: new Set(),
        deletedShelves: new Set(),
        deletedRacks: new Set(),
        deletedDrawers: new Set(),
        deletedBoxes: new Set(),
      };

      async function loadMergedDatabase(): Promise<FreezerDatabase> {
        const env = loadEnv(server.config.mode, server.config.root, "");
        const spreadsheetId = (env.DEV_SPREADSHEET_ID ?? "").trim();
        if (!spreadsheetId) {
          throw new Error(
            "`DEV_SPREADSHEET_ID` is not set. " +
              "Add `DEV_SPREADSHEET_ID=<spreadsheet-id>` to a `.env` file."
          );
        }

        const [spreadsheetName, ...entries] = await Promise.all([
          fetchSpreadsheetName(spreadsheetId),
          ...SHEET_NAMES.map(
            async (sheetName): Promise<[SheetName, string[][]]> => [
              sheetName,
              await fetchSheetValues(spreadsheetId, sheetName),
            ]
          ),
        ]);
        const sheetValues = Object.fromEntries(entries) as SheetValues;
        const spreadsheetUrl =
          "https://docs.google.com/spreadsheets/d/" +
          encodeURIComponent(spreadsheetId) +
          "/edit";
        const base = parseDatabase(
          spreadsheetName,
          spreadsheetUrl,
          sheetValues,
          {
            skipFormulaRow: false,
          }
        );
        return mergeDevOverlay(base, devOverlay);
      }

      server.middlewares.use(DEV_DATABASE_PATH, async (_req, res) => {
        try {
          const database = await loadMergedDatabase();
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

      server.middlewares.use(DEV_ENTITIES_PATH, async (req, res) => {
        if (
          req.method !== "POST" &&
          req.method !== "PUT" &&
          req.method !== "DELETE"
        ) {
          res.statusCode = 405;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ error: "Method not allowed." }));
          return;
        }

        try {
          const current = await loadMergedDatabase();
          if (req.method === "POST") {
            const request = (await readJsonBody(req)) as CreateEntityRequest;
            const result = applyDevCreateEntity(current, devOverlay, request);
            const database = mergeDevOverlay(current, devOverlay);
            if (!result.ok) {
              const payload: CreateEntityResponse = {
                ok: false,
                reason: "duplicate_number",
                error: result.error,
                database,
              };
              res.statusCode = 409;
              res.setHeader("Content-Type", "application/json; charset=utf-8");
              res.end(JSON.stringify(payload));
              return;
            }
            const payload: CreateEntityResponse = {
              ok: true,
              createdIds: result.createdIds,
              createdNumbers: result.createdNumbers,
              database,
            };
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(JSON.stringify(payload));
            return;
          }

          if (req.method === "DELETE") {
            const request = (await readJsonBody(req)) as DeleteEntityRequest;
            applyDevDeleteEntity(current, devOverlay, request);
            const database = mergeDevOverlay(current, devOverlay);
            const payload: DeleteEntityResponse = { database };
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(JSON.stringify(payload));
            return;
          }

          const request = (await readJsonBody(req)) as UpdateEntityRequest;
          applyDevUpdateEntity(current, devOverlay, request);
          const database = mergeDevOverlay(current, devOverlay);
          const payload: UpdateEntityResponse = { database };
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify(payload));
        } catch (error) {
          const message =
            error instanceof Error ? error.message : String(error);
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ error: message }));
        }
      });
    },
  };
}

function mergeDevOverlay(
  base: FreezerDatabase,
  overlay: DevOverlay
): FreezerDatabase {
  const freezers = dedupeById([...base.freezers, ...overlay.freezers])
    .filter((freezer) => !overlay.deletedFreezers.has(freezer.id))
    .map((freezer) => {
      const patch = overlay.updatedFreezers.get(freezer.id);
      return patch ? { ...freezer, name: patch.name } : freezer;
    })
    .sort(compareByNumberThenId);
  const shelves = dedupeById([...base.shelves, ...overlay.shelves])
    .filter((shelf) => !overlay.deletedShelves.has(shelf.id))
    .sort(compareByNumberThenId);
  const racks = dedupeById([...base.racks, ...overlay.racks])
    .filter((rack) => !overlay.deletedRacks.has(rack.id))
    .sort(compareByNumberThenId);
  const drawers = dedupeById([...base.drawers, ...overlay.drawers])
    .filter((drawer) => !overlay.deletedDrawers.has(drawer.id))
    .sort(compareByNumberThenId);
  const boxes = dedupeById([...base.boxes, ...overlay.boxes])
    .filter((box) => !overlay.deletedBoxes.has(box.id))
    .map((box) => {
      const patch = overlay.updatedBoxes.get(box.id);
      return patch ? { ...box, ...patch } : box;
    })
    .sort(compareByNumberThenId);
  const categories = Array.from(
    new Set(boxes.flatMap((box) => box.categories))
  ).sort((a, b) => a.localeCompare(b));

  return {
    spreadsheetName: base.spreadsheetName,
    spreadsheetUrl: base.spreadsheetUrl,
    categories,
    freezers,
    shelves,
    racks,
    drawers,
    boxes,
  };
}

type DevCreateResult =
  | { ok: true; createdIds: string[]; createdNumbers: number[] }
  | { ok: false; error: string };

function validateDevRequestedNumber(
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

function formatDevDuplicateNumbersError(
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

function applyDevCreateEntity(
  current: FreezerDatabase,
  created: DevOverlay,
  request: CreateEntityRequest
): DevCreateResult {
  switch (request.kind) {
    case "freezer": {
      const requestedNumber = validateDevRequestedNumber(
        request.number,
        "Freezer"
      );
      const descendants = normalizeCreateDescendants(
        "freezer",
        request.descendants
      );
      if (current.freezers.some((f) => f.number === requestedNumber)) {
        return {
          ok: false,
          error: formatDevDuplicateNumbersError("Freezer", "Freezers", "", [
            requestedNumber,
          ]),
        };
      }
      const createdId = `F${requestedNumber}`;
      created.deletedFreezers.delete(createdId);
      created.updatedFreezers.delete(createdId);
      created.freezers.push({
        id: createdId,
        name: (request.name ?? "").trim(),
        number: requestedNumber,
      });
      populateDevDescendants(created, "freezer", [createdId], descendants);
      return {
        ok: true,
        createdIds: [createdId],
        createdNumbers: [requestedNumber],
      };
    }

    case "shelf": {
      const freezerId = (request.freezerId ?? "").trim();
      if (!current.freezers.some((f) => f.id === freezerId)) {
        throw new Error(`Freezer "${freezerId}" was not found.`);
      }
      const requestedNumbers = normalizeRequestedNumbers(
        request.numbers,
        "Shelf"
      );
      const descendants = normalizeCreateDescendants(
        "shelf",
        request.descendants,
        requestedNumbers.length
      );
      const existing = new Set(
        current.shelves
          .filter((s) => s.freezerId === freezerId)
          .map((s) => s.number)
      );
      const conflicts = requestedNumbers.filter((num) => existing.has(num));
      if (conflicts.length > 0) {
        return {
          ok: false,
          error: formatDevDuplicateNumbersError(
            "Shelf",
            "Shelves",
            " in this freezer",
            conflicts
          ),
        };
      }
      const createdIds: string[] = [];
      for (const num of requestedNumbers) {
        const createdId = `${freezerId}-S${num}`;
        created.deletedShelves.delete(createdId);
        created.shelves.push({ id: createdId, freezerId, number: num });
        createdIds.push(createdId);
      }
      populateDevDescendants(created, "shelf", createdIds, descendants);
      return { ok: true, createdIds, createdNumbers: requestedNumbers };
    }

    case "rack": {
      const shelfId = (request.shelfId ?? "").trim();
      if (!current.shelves.some((s) => s.id === shelfId)) {
        throw new Error(`Shelf "${shelfId}" was not found.`);
      }
      const requestedNumbers = normalizeRequestedNumbers(
        request.numbers,
        "Rack"
      );
      const descendants = normalizeCreateDescendants(
        "rack",
        request.descendants,
        requestedNumbers.length
      );
      const existing = new Set(
        current.racks.filter((r) => r.shelfId === shelfId).map((r) => r.number)
      );
      const conflicts = requestedNumbers.filter((num) => existing.has(num));
      if (conflicts.length > 0) {
        return {
          ok: false,
          error: formatDevDuplicateNumbersError(
            "Rack",
            "Racks",
            " on this shelf",
            conflicts
          ),
        };
      }
      const createdIds: string[] = [];
      for (const num of requestedNumbers) {
        const createdId = `${shelfId}-R${num}`;
        created.deletedRacks.delete(createdId);
        created.racks.push({ id: createdId, shelfId, number: num });
        createdIds.push(createdId);
      }
      populateDevDescendants(created, "rack", createdIds, descendants);
      return { ok: true, createdIds, createdNumbers: requestedNumbers };
    }

    case "drawer": {
      const rackId = (request.rackId ?? "").trim();
      if (!current.racks.some((r) => r.id === rackId)) {
        throw new Error(`Rack "${rackId}" was not found.`);
      }
      const requestedNumbers = normalizeRequestedNumbers(
        request.numbers,
        "Drawer"
      );
      const descendants = normalizeCreateDescendants(
        "drawer",
        request.descendants,
        requestedNumbers.length
      );
      const existing = new Set(
        current.drawers.filter((d) => d.rackId === rackId).map((d) => d.number)
      );
      const conflicts = requestedNumbers.filter((num) => existing.has(num));
      if (conflicts.length > 0) {
        return {
          ok: false,
          error: formatDevDuplicateNumbersError(
            "Drawer",
            "Drawers",
            " in this rack",
            conflicts
          ),
        };
      }
      const createdIds: string[] = [];
      for (const num of requestedNumbers) {
        const createdId = `${rackId}-D${num}`;
        created.deletedDrawers.delete(createdId);
        created.drawers.push({ id: createdId, rackId, number: num });
        createdIds.push(createdId);
      }
      populateDevDescendants(created, "drawer", createdIds, descendants);
      return { ok: true, createdIds, createdNumbers: requestedNumbers };
    }

    case "box": {
      const drawerId = (request.drawerId ?? "").trim();
      if (!current.drawers.some((d) => d.id === drawerId)) {
        throw new Error(`Drawer "${drawerId}" was not found.`);
      }
      const requestedNumbers = normalizeRequestedNumbers(
        request.numbers,
        "Box"
      );
      const owner = (request.owner ?? "").trim();
      const boxName = (request.name ?? "").trim();
      const notes = (request.notes ?? "").trim();
      const override = (request.override ?? "").trim();
      const existing = new Set(
        current.boxes
          .filter((b) => b.drawerId === drawerId)
          .map((b) => b.number)
      );
      const conflicts = requestedNumbers.filter((num) => existing.has(num));
      if (conflicts.length > 0) {
        return {
          ok: false,
          error: formatDevDuplicateNumbersError(
            "Box",
            "Boxes",
            " in this drawer",
            conflicts
          ),
        };
      }
      const categories = Array.from(
        new Set(
          (request.categories ?? [])
            .map((entry) => entry.replace(/[\r\n]+/g, " ").trim())
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b));
      const createdIds: string[] = [];
      for (const num of requestedNumbers) {
        const createdId = `${drawerId}-B${num}`;
        created.deletedBoxes.delete(createdId);
        created.updatedBoxes.delete(createdId);
        created.boxes.push({
          id: createdId,
          drawerId,
          number: num,
          name: boxName,
          owner,
          categories: [...categories],
          notes,
          override,
          grid: GRID_ROWS.map(() => GRID_COLS.map(() => "")),
        });
        createdIds.push(createdId);
      }
      return { ok: true, createdIds, createdNumbers: requestedNumbers };
    }

    default: {
      const exhaustiveCheck: never = request;
      throw new Error(`Unsupported entity kind: ${String(exhaustiveCheck)}`);
    }
  }
}

function populateDevDescendants(
  created: DevOverlay,
  rootKind: EntityKind,
  rootIds: readonly string[],
  descendants: NormalizedCreateDescendants
): void {
  const shelfIds: string[] = rootKind === "shelf" ? [...rootIds] : [];
  if (rootKind === "freezer" && descendants.shelves > 0) {
    for (const freezerId of rootIds) {
      for (let s = 1; s <= descendants.shelves; s++) {
        const id = `${freezerId}-S${s}`;
        created.deletedShelves.delete(id);
        created.shelves.push({ id, freezerId, number: s });
        shelfIds.push(id);
      }
    }
  }

  const rackIds: string[] = rootKind === "rack" ? [...rootIds] : [];
  if (shelfIds.length > 0 && descendants.racksPerShelf > 0) {
    for (const shelfId of shelfIds) {
      for (let r = 1; r <= descendants.racksPerShelf; r++) {
        const id = `${shelfId}-R${r}`;
        created.deletedRacks.delete(id);
        created.racks.push({ id, shelfId, number: r });
        rackIds.push(id);
      }
    }
  }

  const drawerIds: string[] = rootKind === "drawer" ? [...rootIds] : [];
  if (rackIds.length > 0 && descendants.drawersPerRack > 0) {
    for (const rackId of rackIds) {
      for (let d = 1; d <= descendants.drawersPerRack; d++) {
        const id = `${rackId}-D${d}`;
        created.deletedDrawers.delete(id);
        created.drawers.push({ id, rackId, number: d });
        drawerIds.push(id);
      }
    }
  }

  if (drawerIds.length > 0 && descendants.boxesPerDrawer > 0) {
    for (const drawerId of drawerIds) {
      for (let b = 1; b <= descendants.boxesPerDrawer; b++) {
        const id = `${drawerId}-B${b}`;
        created.deletedBoxes.delete(id);
        created.updatedBoxes.delete(id);
        created.boxes.push({
          id,
          drawerId,
          number: b,
          name: "",
          owner: "",
          categories: [],
          notes: "",
          override: "",
          grid: GRID_ROWS.map(() => GRID_COLS.map(() => "")),
        });
      }
    }
  }
}

function applyDevUpdateEntity(
  current: FreezerDatabase,
  overlay: DevOverlay,
  request: UpdateEntityRequest
): void {
  switch (request.kind) {
    case "freezer": {
      const id = (request.id ?? "").trim();
      if (!current.freezers.some((f) => f.id === id)) {
        throw new Error(`Freezer "${id}" was not found.`);
      }
      overlay.updatedFreezers.set(id, { name: (request.name ?? "").trim() });
      return;
    }

    case "box": {
      const id = (request.id ?? "").trim();
      if (!current.boxes.some((b) => b.id === id)) {
        throw new Error(`Box "${id}" was not found.`);
      }
      const owner = (request.owner ?? "").trim();
      if (
        !Array.isArray(request.grid) ||
        request.grid.length !== GRID_ROWS.length ||
        request.grid.some(
          (row) => !Array.isArray(row) || row.length !== GRID_COLS.length
        )
      ) {
        throw new Error("Box grid must be a 9x9 matrix.");
      }
      const categories = Array.from(
        new Set(
          (request.categories ?? [])
            .map((entry) => entry.replace(/[\r\n]+/g, " ").trim())
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b));
      overlay.updatedBoxes.set(id, {
        name: (request.name ?? "").trim(),
        owner,
        categories,
        notes: (request.notes ?? "").trim(),
        override: (request.override ?? "").trim(),
        grid: request.grid.map((row) =>
          row.map((cell) => (typeof cell === "string" ? cell.trim() : ""))
        ),
      });
      return;
    }

    case "box-override": {
      const id = (request.id ?? "").trim();
      const existing = current.boxes.find((b) => b.id === id);
      if (!existing) {
        throw new Error(`Box "${id}" was not found.`);
      }
      overlay.updatedBoxes.set(id, {
        name: existing.name,
        owner: existing.owner,
        categories: [...existing.categories],
        notes: existing.notes,
        override: (request.override ?? "").trim(),
        grid: existing.grid.map((row) => [...row]),
      });
      return;
    }

    case "box-cell": {
      const id = (request.id ?? "").trim();
      const existing = current.boxes.find((b) => b.id === id);
      if (!existing) {
        throw new Error(`Box "${id}" was not found.`);
      }
      const cellKey = (request.cellKey ?? "").trim();
      const rowLetter = cellKey[0];
      const colNumber = Number(cellKey.slice(1));
      const rowIndex = GRID_ROWS.indexOf(
        rowLetter as (typeof GRID_ROWS)[number]
      );
      const colIndex = colNumber - 1;
      if (
        rowIndex < 0 ||
        !Number.isInteger(colNumber) ||
        colIndex < 0 ||
        colIndex >= GRID_COLS.length ||
        cellKey !== `${rowLetter}${colNumber}`
      ) {
        throw new Error(`Invalid grid cell "${cellKey}".`);
      }
      const nextGrid = existing.grid.map((row) => [...row]);
      nextGrid[rowIndex][colIndex] = (request.value ?? "").trim();
      overlay.updatedBoxes.set(id, {
        name: existing.name,
        owner: existing.owner,
        categories: [...existing.categories],
        notes: existing.notes,
        override: existing.override,
        grid: nextGrid,
      });
      return;
    }

    default: {
      const exhaustiveCheck: never = request;
      throw new Error(`Unsupported entity kind: ${String(exhaustiveCheck)}`);
    }
  }
}

function applyDevDeleteEntity(
  current: FreezerDatabase,
  overlay: DevOverlay,
  request: DeleteEntityRequest
): void {
  const id = (request.id ?? "").trim();
  if (!id) throw new Error("Entity ID is required.");

  const exists =
    request.kind === "freezer"
      ? current.freezers.some((f) => f.id === id)
      : request.kind === "shelf"
        ? current.shelves.some((s) => s.id === id)
        : request.kind === "rack"
          ? current.racks.some((r) => r.id === id)
          : request.kind === "drawer"
            ? current.drawers.some((d) => d.id === id)
            : request.kind === "box"
              ? current.boxes.some((b) => b.id === id)
              : false;
  if (!exists) {
    throw new Error(`Entity "${id}" (${request.kind}) was not found.`);
  }

  const plan = getEntityDeletionPlan(current, request.kind, id);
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

  for (const freezerId of plan.freezerIds) {
    overlay.deletedFreezers.add(freezerId);
    overlay.updatedFreezers.delete(freezerId);
  }
  for (const shelfId of plan.shelfIds) {
    overlay.deletedShelves.add(shelfId);
  }
  for (const rackId of plan.rackIds) {
    overlay.deletedRacks.add(rackId);
  }
  for (const drawerId of plan.drawerIds) {
    overlay.deletedDrawers.add(drawerId);
  }
  for (const boxId of plan.boxIds) {
    overlay.deletedBoxes.add(boxId);
    overlay.updatedBoxes.delete(boxId);
  }

  overlay.freezers = overlay.freezers.filter(
    (f) => !overlay.deletedFreezers.has(f.id)
  );
  overlay.shelves = overlay.shelves.filter(
    (s) => !overlay.deletedShelves.has(s.id)
  );
  overlay.racks = overlay.racks.filter((r) => !overlay.deletedRacks.has(r.id));
  overlay.drawers = overlay.drawers.filter(
    (d) => !overlay.deletedDrawers.has(d.id)
  );
  overlay.boxes = overlay.boxes.filter((b) => !overlay.deletedBoxes.has(b.id));
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const byId = new Map<string, T>();
  for (const item of items) {
    byId.set(item.id, item);
  }
  return Array.from(byId.values());
}

function compareByNumberThenId(
  a: { number: number; id: string },
  b: { number: number; id: string }
): number {
  if (a.number !== b.number) return a.number - b.number;
  return a.id.localeCompare(b.id);
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return JSON.parse(raw) as unknown;
}

async function fetchSpreadsheetName(spreadsheetId: string): Promise<string> {
  try {
    const url =
      "https://docs.google.com/spreadsheets/d/" +
      encodeURIComponent(spreadsheetId) +
      "/htmlview";
    const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
    if (!response.ok) return DEV_FALLBACK_TITLE;

    const headHtml = await readHtmlHead(response);
    const ogMatch =
      headHtml.match(
        /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["']/i
      ) ??
      headHtml.match(
        /<meta[^>]+content=["']([^"']*)["'][^>]+property=["']og:title["']/i
      );
    if (ogMatch?.[1]) {
      const decoded = decodeHtmlEntities(ogMatch[1]).trim();
      if (decoded) return decoded;
    }

    const titleMatch = headHtml.match(/<title>([\s\S]*?)<\/title>/i);
    if (titleMatch?.[1]) {
      const cleaned = decodeHtmlEntities(titleMatch[1])
        .replace(/\s*-\s*Google\s+(Sheets|Drive)\s*$/i, "")
        .trim();
      if (cleaned) return cleaned;
    }
  } catch {
    // Fall back to the default dev title if the title fetch fails or times out.
  }
  return DEV_FALLBACK_TITLE;
}

async function readHtmlHead(response: Response): Promise<string> {
  if (!response.body) return response.text();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let html = "";
  let totalBytes = 0;
  try {
    while (totalBytes < MAX_HEAD_SCAN_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      html += decoder.decode(value, { stream: true });
      if (/<\/head>/i.test(html)) break;
    }
    html += decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
  }
  return html;
}

function decodeHtmlEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,
    (entity, code: string) => {
      switch (code.toLowerCase()) {
        case "amp":
          return "&";
        case "lt":
          return "<";
        case "gt":
          return ">";
        case "quot":
          return '"';
        case "apos":
          return "'";
        default: {
          const isHex = code.startsWith("#x") || code.startsWith("#X");
          const num = Number.parseInt(
            code.slice(isHex ? 2 : 1),
            isHex ? 16 : 10
          );
          return Number.isFinite(num) ? String.fromCodePoint(num) : entity;
        }
      }
    }
  );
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
