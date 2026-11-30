export const GRID_ROWS = ["A", "B", "C", "D", "E", "F", "G", "H", "I"] as const;
export const GRID_COLS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export interface Freezer {
  id: string;
  name: string;
  number: number;
}

export interface Shelf {
  id: string;
  freezerId: string;
  number: number;
}

export interface Rack {
  id: string;
  shelfId: string;
  number: number;
}

export interface Drawer {
  id: string;
  rackId: string;
  number: number;
}

export interface Box {
  id: string;
  drawerId: string;
  number: number;
  name: string;
  owner: string;
  categories: string[];
  notes: string;
  override: string;
  grid: string[][];
}

export interface FreezerDatabase {
  spreadsheetName: string;
  spreadsheetUrl: string;
  categories: string[];
  freezers: Freezer[];
  shelves: Shelf[];
  racks: Rack[];
  drawers: Drawer[];
  boxes: Box[];
}

export type EntityKind = "freezer" | "shelf" | "rack" | "drawer" | "box";

export const MAX_CREATED_ENTITIES = 1_000;

export interface CreateEntityDescendants {
  shelves?: number;
  racks?: number;
  drawers?: number;
  boxes?: number;
}

export interface NormalizedCreateDescendants {
  shelves: number;
  racksPerShelf: number;
  drawersPerRack: number;
  boxesPerDrawer: number;
  totalShelves: number;
  totalRacks: number;
  totalDrawers: number;
  totalBoxes: number;
  totalDescendants: number;
  totalItems: number;
}

export type CreateEntityRequest =
  | {
      kind: "freezer";
      number: number;
      name?: string;
      descendants?: CreateEntityDescendants;
    }
  | {
      kind: "shelf";
      freezerId: string;
      numbers: number[];
      descendants?: CreateEntityDescendants;
    }
  | {
      kind: "rack";
      shelfId: string;
      numbers: number[];
      descendants?: CreateEntityDescendants;
    }
  | {
      kind: "drawer";
      rackId: string;
      numbers: number[];
      descendants?: CreateEntityDescendants;
    }
  | {
      kind: "box";
      drawerId: string;
      numbers: number[];
      name?: string;
      owner?: string;
      categories?: string[];
      notes?: string;
      override?: string;
    };

export type CreateEntityResponse =
  | {
      ok: true;
      createdIds: string[];
      createdNumbers: number[];
      database: FreezerDatabase;
    }
  | {
      ok: false;
      reason: "duplicate_number";
      error: string;
      database: FreezerDatabase;
    };

export type UpdateEntityRequest =
  | {
      kind: "freezer";
      id: string;
      name: string;
    }
  | {
      kind: "box";
      id: string;
      name: string;
      owner: string;
      categories: string[];
      notes: string;
      override: string;
      grid: string[][];
    }
  | {
      kind: "box-override";
      id: string;
      override: string;
    }
  | {
      kind: "box-cell";
      id: string;
      cellKey: string;
      value: string;
    };

export interface UpdateEntityResponse {
  database: FreezerDatabase;
}

export interface DeleteEntityRequest {
  kind: EntityKind;
  id: string;
}

export interface DeleteEntityResponse {
  database: FreezerDatabase;
}

export interface EntityDeletionPlan {
  freezerIds: string[];
  shelfIds: string[];
  rackIds: string[];
  drawerIds: string[];
  boxIds: string[];
  nonEmptyBoxIds: string[];
}

/**
 * Returns true when a box has no whole-box override text and no non-empty
 * grid cells.
 */
export function isBoxEmpty(box: Pick<Box, "override" | "grid">): boolean {
  if (box.override.trim().length > 0) return false;
  return box.grid.every((row) => row.every((cell) => cell.trim().length === 0));
}

/**
 * Collects the target entity and all of its descendant IDs across the 5-level
 * hierarchy, along with any descendant boxes that still contain content.
 */
export function getEntityDeletionPlan(
  database: FreezerDatabase,
  kind: EntityKind,
  id: string
): EntityDeletionPlan {
  const freezerIds = kind === "freezer" ? [id] : [];
  const freezerSet = new Set(freezerIds);

  const shelfIds =
    kind === "shelf"
      ? [id]
      : freezerSet.size > 0
        ? database.shelves
            .filter((s) => freezerSet.has(s.freezerId))
            .map((s) => s.id)
        : [];
  const shelfSet = new Set(shelfIds);

  const rackIds =
    kind === "rack"
      ? [id]
      : shelfSet.size > 0
        ? database.racks.filter((r) => shelfSet.has(r.shelfId)).map((r) => r.id)
        : [];
  const rackSet = new Set(rackIds);

  const drawerIds =
    kind === "drawer"
      ? [id]
      : rackSet.size > 0
        ? database.drawers.filter((d) => rackSet.has(d.rackId)).map((d) => d.id)
        : [];
  const drawerSet = new Set(drawerIds);

  const targetBoxes =
    kind === "box"
      ? database.boxes.filter((b) => b.id === id)
      : drawerSet.size > 0
        ? database.boxes.filter((b) => drawerSet.has(b.drawerId))
        : [];

  return {
    freezerIds,
    shelfIds,
    rackIds,
    drawerIds,
    boxIds: targetBoxes.map((b) => b.id),
    nonEmptyBoxIds: targetBoxes.filter((b) => !isBoxEmpty(b)).map((b) => b.id),
  };
}

function parseNonNegativeCount(raw: unknown, label: string): number {
  if (raw === undefined || raw === null) return 0;
  if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }
  return raw;
}

/**
 * Validates a non-empty list of unique positive integer entity numbers for
 * batch creation and enforces the global batch size limit.
 */
export function normalizeRequestedNumbers(
  rawNumbers: unknown,
  entityLabel: string
): number[] {
  if (!Array.isArray(rawNumbers) || rawNumbers.length === 0) {
    throw new Error(
      `At least one ${entityLabel.toLowerCase()} number is required.`
    );
  }
  if (rawNumbers.length > MAX_CREATED_ENTITIES) {
    const limit = MAX_CREATED_ENTITIES.toLocaleString();
    throw new Error(
      `Cannot create ${rawNumbers.length.toLocaleString()} items at once ` +
        `(limit is ${limit}).`
    );
  }
  const seen = new Set<number>();
  const normalized: number[] = [];
  for (const raw of rawNumbers) {
    if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 1) {
      throw new Error(`${entityLabel} number must be a positive integer.`);
    }
    if (seen.has(raw)) {
      throw new Error(
        `Duplicate ${entityLabel.toLowerCase()} number ${raw} in request.`
      );
    }
    seen.add(raw);
    normalized.push(raw);
  }
  return normalized;
}

/**
 * Validates and normalizes optional auto-creation counts for descendants of
 * newly created entities, computing total row counts across all levels.
 */
export function normalizeCreateDescendants(
  kind: EntityKind,
  raw?: CreateEntityDescendants,
  rootCount = 1
): NormalizedCreateDescendants {
  if (
    typeof rootCount !== "number" ||
    !Number.isInteger(rootCount) ||
    rootCount < 1
  ) {
    throw new Error("Count must be a positive integer.");
  }

  const shelves =
    kind === "freezer" ? parseNonNegativeCount(raw?.shelves, "Shelves") : 0;
  const racksPerShelf =
    kind === "shelf" || (kind === "freezer" && shelves > 0)
      ? parseNonNegativeCount(
          raw?.racks,
          kind === "shelf" && rootCount === 1 ? "Racks" : "Racks per shelf"
        )
      : 0;
  const drawersPerRack =
    kind === "rack" ||
    ((kind === "freezer" || kind === "shelf") && racksPerShelf > 0)
      ? parseNonNegativeCount(
          raw?.drawers,
          kind === "rack" && rootCount === 1 ? "Drawers" : "Drawers per rack"
        )
      : 0;
  const boxesPerDrawer =
    kind === "drawer" ||
    ((kind === "freezer" || kind === "shelf" || kind === "rack") &&
      drawersPerRack > 0)
      ? parseNonNegativeCount(
          raw?.boxes,
          kind === "drawer" && rootCount === 1 ? "Boxes" : "Boxes per drawer"
        )
      : 0;

  const totalShelves = shelves;
  const totalRacks =
    kind === "shelf" ? rootCount * racksPerShelf : totalShelves * racksPerShelf;
  const totalDrawers =
    kind === "rack" ? rootCount * drawersPerRack : totalRacks * drawersPerRack;
  const totalBoxes =
    kind === "drawer"
      ? rootCount * boxesPerDrawer
      : totalDrawers * boxesPerDrawer;
  const totalDescendants =
    totalShelves + totalRacks + totalDrawers + totalBoxes;
  const totalItems = rootCount + totalDescendants;

  if (totalItems > MAX_CREATED_ENTITIES) {
    const limit = MAX_CREATED_ENTITIES.toLocaleString();
    throw new Error(
      `Cannot create ${totalItems.toLocaleString()} items at once ` +
        `(limit is ${limit}).`
    );
  }

  return {
    shelves,
    racksPerShelf,
    drawersPerRack,
    boxesPerDrawer,
    totalShelves,
    totalRacks,
    totalDrawers,
    totalBoxes,
    totalDescendants,
    totalItems,
  };
}

/**
 * Computes the smallest unused positive integer (`1`, `2`, ...) for a new
 * entity within its parent. Returns `max + 1` when existing numbers are
 * contiguous from `1`, or fills the lowest gap freed by deletion.
 */
export function getNextEntityNumber(numbers: readonly number[]): number {
  return getNextEntityNumbers(numbers, 1, 1)[0];
}

/**
 * Computes `count` lowest unused positive integers starting at or above
 * `startNumber`, skipping any numbers already present in `existingNumbers`.
 */
export function getNextEntityNumbers(
  existingNumbers: readonly number[],
  startNumber: number,
  count: number
): number[] {
  if (count <= 0) return [];
  const used = new Set<number>();
  for (const num of existingNumbers) {
    if (Number.isInteger(num) && num >= 1) {
      used.add(num);
    }
  }
  const result: number[] = [];
  let candidate = Math.max(1, Math.trunc(startNumber));
  while (result.length < count) {
    if (!used.has(candidate)) {
      result.push(candidate);
    }
    candidate += 1;
  }
  return result;
}

/**
 * Formats an ascending list of entity numbers for compact display, collapsing
 * contiguous runs of 3 or more into hyphenated ranges (e.g. `2, 4-6`).
 */
export function formatEntityNumberPreview(numbers: readonly number[]): string {
  if (numbers.length === 0) return "";
  const segments: string[] = [];
  let i = 0;
  while (i < numbers.length) {
    const runStart = numbers[i];
    let runEnd = runStart;
    while (i + 1 < numbers.length && numbers[i + 1] === runEnd + 1) {
      i += 1;
      runEnd = numbers[i];
    }
    const runLength = runEnd - runStart + 1;
    if (runLength >= 3) {
      segments.push(`${runStart}-${runEnd}`);
    } else if (runLength === 2) {
      segments.push(String(runStart), String(runEnd));
    } else {
      segments.push(String(runStart));
    }
    i += 1;
  }

  if (segments.length <= 10) {
    return segments.join(", ");
  }
  const head = segments.slice(0, 8).join(", ");
  const tail = segments[segments.length - 1];
  return `${head}, ..., ${tail}`;
}
