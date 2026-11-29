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
      number: number;
      name?: string;
    }
  | {
      kind: "shelf";
      freezerId: string;
      number: number;
    }
  | {
      kind: "rack";
      shelfId: string;
      number: number;
    }
  | {
      kind: "drawer";
      rackId: string;
      number: number;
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
