import {
  type Box,
  type Drawer,
  type Freezer,
  type FreezerDatabase,
  GRID_COLS,
  GRID_ROWS,
  type Rack,
  type Shelf,
} from "$lib/types";

export const UNASSIGNED_OWNER = "__unassigned__";

export interface IndexedBox {
  box: Box;
  freezer: Freezer | null;
  shelf: Shelf | null;
  rack: Rack | null;
  drawer: Drawer | null;
  pathSegments: string[];
  filledCells: number;
}

export interface SearchFilters {
  query: string;
  freezerId: string;
  owners: string[];
  categories: string[];
}

export interface MatchedGridCell {
  key: string;
  value: string;
}

export interface SearchResult {
  indexed: IndexedBox;
  matchedCells: MatchedGridCell[];
}

export function parseSearchFiltersFromHash(rawHash: string): SearchFilters {
  const withoutLeadingHash = rawHash.replace(/^#/, "");
  const queryIndex = withoutLeadingHash.indexOf("?");
  if (queryIndex === -1) {
    return { query: "", freezerId: "", owners: [], categories: [] };
  }

  const rawQuery = withoutLeadingHash.slice(queryIndex + 1).split("#", 1)[0];
  const params = new URLSearchParams(rawQuery);

  return {
    query: params.get("q") ?? "",
    freezerId: params.get("freezer") ?? "",
    owners: dedupeNonEmpty(
      params.getAll("owner").map((owner) => owner || UNASSIGNED_OWNER)
    ),
    categories: dedupeNonEmpty(params.getAll("category")),
  };
}

export function serializeSearchQuery(filters: SearchFilters): string {
  const params = new URLSearchParams();
  const trimmedQuery = filters.query.trim();
  if (trimmedQuery) params.set("q", trimmedQuery);
  if (filters.freezerId) params.set("freezer", filters.freezerId);
  for (const owner of dedupeNonEmpty(filters.owners)) {
    params.append("owner", owner === UNASSIGNED_OWNER ? "" : owner);
  }
  for (const category of dedupeNonEmpty(filters.categories)) {
    params.append("category", category);
  }
  const encoded = params.toString();
  return encoded ? `?${encoded}` : "";
}

function dedupeNonEmpty(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (!value || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

export function countFilledGridCells(box: Box): number {
  return box.grid.reduce(
    (total, row) => total + row.filter((cell) => cell.trim().length > 0).length,
    0
  );
}

export function summarizeBoxContent(box: Box): string {
  const filledCells = countFilledGridCells(box);
  const hasOverride = box.override.trim().length > 0;
  if (hasOverride && filledCells > 0) {
    return `Override + ${filledCells} / 81 filled`;
  }
  if (hasOverride) return "Whole-box override";
  if (filledCells > 0) return `${filledCells} / 81 filled`;
  return "Empty";
}

export function buildIndexedBoxes(database: FreezerDatabase): IndexedBox[] {
  const freezersById = new Map(database.freezers.map((f) => [f.id, f]));
  const shelvesById = new Map(database.shelves.map((s) => [s.id, s]));
  const racksById = new Map(database.racks.map((r) => [r.id, r]));
  const drawersById = new Map(database.drawers.map((d) => [d.id, d]));

  const indexed: IndexedBox[] = database.boxes.map((box) => {
    const drawer = drawersById.get(box.drawerId) ?? null;
    const rack = drawer ? (racksById.get(drawer.rackId) ?? null) : null;
    const shelf = rack ? (shelvesById.get(rack.shelfId) ?? null) : null;
    const freezer = shelf ? (freezersById.get(shelf.freezerId) ?? null) : null;

    const pathSegments: string[] = [];
    if (freezer) {
      pathSegments.push(freezer.name || `Freezer ${freezer.number}`);
    }
    if (shelf) pathSegments.push(`Shelf ${shelf.number}`);
    if (rack) pathSegments.push(`Rack ${rack.number}`);
    if (drawer) pathSegments.push(`Drawer ${drawer.number}`);
    pathSegments.push(`Box ${box.number}`);

    return {
      box,
      freezer,
      shelf,
      rack,
      drawer,
      pathSegments,
      filledCells: countFilledGridCells(box),
    };
  });

  indexed.sort((a, b) => {
    const diffs = [
      (a.freezer?.number ?? 0) - (b.freezer?.number ?? 0),
      (a.shelf?.number ?? 0) - (b.shelf?.number ?? 0),
      (a.rack?.number ?? 0) - (b.rack?.number ?? 0),
      (a.drawer?.number ?? 0) - (b.drawer?.number ?? 0),
      a.box.number - b.box.number,
    ];
    for (const diff of diffs) {
      if (diff !== 0) return diff;
    }
    return a.box.id.localeCompare(b.box.id);
  });

  return indexed;
}

export function getAvailableOwners(database: FreezerDatabase): {
  owners: string[];
  hasUnassigned: boolean;
} {
  const ownerSet = new Set<string>();
  let hasUnassigned = false;
  for (const box of database.boxes) {
    if (box.owner) {
      ownerSet.add(box.owner);
    } else {
      hasUnassigned = true;
    }
  }
  return {
    owners: Array.from(ownerSet).sort((a, b) => a.localeCompare(b)),
    hasUnassigned,
  };
}

export function searchBoxes(
  indexedBoxes: IndexedBox[],
  filters: SearchFilters
): SearchResult[] {
  const tokens = filters.query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0);

  const results: SearchResult[] = [];
  for (const indexed of indexedBoxes) {
    const { box, freezer, pathSegments } = indexed;

    if (filters.freezerId && freezer?.id !== filters.freezerId) continue;

    if (filters.owners.length > 0) {
      const boxOwnerKey = box.owner || UNASSIGNED_OWNER;
      if (!filters.owners.includes(boxOwnerKey)) continue;
    }

    if (filters.categories.length > 0) {
      const hasAny = filters.categories.some((cat) =>
        box.categories.includes(cat)
      );
      if (!hasAny) continue;
    }

    if (tokens.length === 0) {
      results.push({ indexed, matchedCells: [] });
      continue;
    }

    const cellEntries: MatchedGridCell[] = [];
    for (let rowIndex = 0; rowIndex < GRID_ROWS.length; rowIndex++) {
      const row = box.grid[rowIndex];
      if (!row) continue;
      for (let colIndex = 0; colIndex < GRID_COLS.length; colIndex++) {
        const value = row[colIndex]?.trim() ?? "";
        if (!value) continue;
        cellEntries.push({
          key: `${GRID_ROWS[rowIndex]}${GRID_COLS[colIndex]}`,
          value,
        });
      }
    }

    const haystack = [
      box.id,
      box.name,
      box.owner,
      ...box.categories,
      box.notes,
      box.override,
      ...pathSegments,
      ...cellEntries.map((cell) => `${cell.key} ${cell.value}`),
    ]
      .join("\n")
      .toLowerCase();

    if (!tokens.every((token) => haystack.includes(token))) continue;

    const matchedCells = cellEntries.filter((cell) => {
      const text = `${cell.key} ${cell.value}`.toLowerCase();
      return tokens.some((token) => text.includes(token));
    });

    results.push({ indexed, matchedCells });
  }

  return results;
}
