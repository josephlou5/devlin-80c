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

export type CreateEntityRequest =
  | {
      kind: "freezer";
      name?: string;
    }
  | {
      kind: "shelf";
      freezerId: string;
    }
  | {
      kind: "rack";
      shelfId: string;
    }
  | {
      kind: "drawer";
      rackId: string;
    }
  | {
      kind: "box";
      drawerId: string;
      name?: string;
      owner: string;
      categories?: string[];
      notes?: string;
      override?: string;
    };

export interface CreateEntityResponse {
  createdId: string;
  createdNumber: number;
  database: FreezerDatabase;
}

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

/**
 * Computes the next sequential positive integer number (`max + 1`, or `1` when
 * empty) for a new entity within its parent.
 */
export function getNextEntityNumber(numbers: readonly number[]): number {
  let max = 0;
  for (const num of numbers) {
    if (Number.isFinite(num) && num > max) {
      max = num;
    }
  }
  return max + 1;
}
