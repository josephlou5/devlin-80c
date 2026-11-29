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
  categories: string[];
  freezers: Freezer[];
  shelves: Shelf[];
  racks: Rack[];
  drawers: Drawer[];
  boxes: Box[];
}
