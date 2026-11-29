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
