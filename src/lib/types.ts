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

export const MAX_AUTO_CREATED_DESCENDANTS = 1_000;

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
      number: number;
      descendants?: CreateEntityDescendants;
    }
  | {
      kind: "rack";
      shelfId: string;
      number: number;
      descendants?: CreateEntityDescendants;
    }
  | {
      kind: "drawer";
      rackId: string;
      number: number;
      descendants?: CreateEntityDescendants;
    }
  | {
      kind: "box";
      drawerId: string;
      number: number;
      name?: string;
      owner?: string;
      categories?: string[];
      notes?: string;
      override?: string;
    };

export type CreateEntityResponse =
  | {
      ok: true;
      createdId: string;
      createdNumber: number;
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
 * Validates and normalizes optional auto-creation counts for descendants of a
 * newly created entity, computing total row counts across all child levels.
 */
export function normalizeCreateDescendants(
  kind: EntityKind,
  raw?: CreateEntityDescendants
): NormalizedCreateDescendants {
  const shelves =
    kind === "freezer" ? parseNonNegativeCount(raw?.shelves, "Shelves") : 0;
  const racksPerShelf =
    kind === "shelf" || (kind === "freezer" && shelves > 0)
      ? parseNonNegativeCount(
          raw?.racks,
          kind === "shelf" ? "Racks" : "Racks per shelf"
        )
      : 0;
  const drawersPerRack =
    kind === "rack" ||
    ((kind === "freezer" || kind === "shelf") && racksPerShelf > 0)
      ? parseNonNegativeCount(
          raw?.drawers,
          kind === "rack" ? "Drawers" : "Drawers per rack"
        )
      : 0;
  const boxesPerDrawer =
    kind === "drawer" ||
    ((kind === "freezer" || kind === "shelf" || kind === "rack") &&
      drawersPerRack > 0)
      ? parseNonNegativeCount(
          raw?.boxes,
          kind === "drawer" ? "Boxes" : "Boxes per drawer"
        )
      : 0;

  const totalShelves = shelves;
  const totalRacks =
    kind === "shelf" ? racksPerShelf : totalShelves * racksPerShelf;
  const totalDrawers =
    kind === "rack" ? drawersPerRack : totalRacks * drawersPerRack;
  const totalBoxes =
    kind === "drawer" ? boxesPerDrawer : totalDrawers * boxesPerDrawer;
  const totalDescendants =
    totalShelves + totalRacks + totalDrawers + totalBoxes;

  if (totalDescendants > MAX_AUTO_CREATED_DESCENDANTS) {
    const limit = MAX_AUTO_CREATED_DESCENDANTS.toLocaleString();
    throw new Error(
      `Cannot auto-create ${totalDescendants.toLocaleString()} descendant ` +
        `items at once (limit is ${limit}).`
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
  };
}

/**
 * Computes the smallest unused positive integer (`1`, `2`, ...) for a new
 * entity within its parent. Returns `max + 1` when existing numbers are
 * contiguous from `1`, or fills the lowest gap freed by deletion.
 */
export function getNextEntityNumber(numbers: readonly number[]): number {
  const used = new Set<number>();
  for (const num of numbers) {
    if (Number.isInteger(num) && num >= 1) {
      used.add(num);
    }
  }
  let candidate = 1;
  while (used.has(candidate)) {
    candidate += 1;
  }
  return candidate;
}
