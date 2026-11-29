import { goto } from "$app/navigation";
import type {
  Box,
  Drawer,
  Freezer,
  FreezerDatabase,
  Rack,
  Shelf,
} from "$lib/types";

const CELL_KEY_PATTERN = /^[A-I][1-9]$/;

export interface BrowseRouteParams {
  id?: string;
  cell?: string;
}

export interface ResolvedSelection {
  freezer: Freezer | null;
  shelf: Shelf | null;
  rack: Rack | null;
  drawer: Drawer | null;
  box: Box | null;
  cellKey: string | null;
  notFound: boolean;
}

class NavigationState {
  lastBrowseParams = $state<BrowseRouteParams>({});
  lastSearchQuery = $state("");
  private suppressNextAppsScriptPush = false;
  private replaceNextAppsScriptSync = false;
  private lastAppsScriptHash: string | null = null;
  private initializedAppsScriptSync = false;

  rememberBrowseParams(id?: string, cell?: string): void {
    this.lastBrowseParams = makeBrowseParams(id, cell);
  }

  rememberSearchQuery(queryString: string): void {
    this.lastSearchQuery = queryString;
  }

  /**
   * Marks the next Apps Script history sync (triggered by `afterNavigate`) as a
   * replacement instead of pushing a new outer history entry.
   */
  markNextAppsScriptSyncReplace(): void {
    this.replaceNextAppsScriptSync = true;
  }

  /**
   * Initializes bidirectional hash sync with Apps Script's outer `/exec` URL
   * via `google.script.url` and `google.script.history`. No-op during local
   * dev, where SvelteKit's hash router talks directly to `window.location`.
   */
  initAppsScriptHistorySync(): void {
    if (this.initializedAppsScriptSync || !hasAppsScriptHistory()) return;
    this.initializedAppsScriptSync = true;

    google.script.url.getLocation((location) => {
      const normalized = normalizeHashPath(location.hash);
      this.lastAppsScriptHash = toAppsScriptHash(normalized);
      if (normalized !== "/") {
        this.navigateFromAppsScriptHost(normalized);
      }
    });

    google.script.history.setChangeHandler((event) => {
      const normalized = normalizeHashPath(event.location.hash);
      this.lastAppsScriptHash = toAppsScriptHash(normalized);
      this.navigateFromAppsScriptHost(normalized);
    });
  }

  /**
   * Mirrors SvelteKit client navigations into Apps Script's outer `/exec` URL
   * so browser Back/Forward and shareable links work inside `HtmlService`.
   */
  syncRouteToAppsScript(
    urlHash: string,
    options: { replace?: boolean } = {}
  ): void {
    const shouldReplace = Boolean(
      options.replace || this.replaceNextAppsScriptSync
    );
    this.replaceNextAppsScriptSync = false;
    if (!hasAppsScriptHistory()) return;
    if (this.suppressNextAppsScriptPush) {
      this.suppressNextAppsScriptPush = false;
      return;
    }

    const nextHash = toAppsScriptHash(normalizeHashPath(urlHash));
    if (nextHash === this.lastAppsScriptHash) return;
    this.lastAppsScriptHash = nextHash;

    if (shouldReplace) {
      google.script.history.replace(null, undefined, nextHash);
    } else {
      google.script.history.push(null, undefined, nextHash);
    }
  }

  private navigateFromAppsScriptHost(hashPath: string): void {
    this.suppressNextAppsScriptPush = true;
    // `hashPath` is a normalized hash route path from `google.script.url` /
    // `google.script.history` (such as `/F1-S1` or `/search`).
    // eslint-disable-next-line svelte/no-navigation-without-resolve
    void goto(`#${hashPath}`, { replaceState: true });
  }
}

export const navState = new NavigationState();

export function makeBrowseParams(
  id?: string | null,
  cell?: string | null
): BrowseRouteParams {
  if (!id) return {};
  if (cell) return { id, cell: cell.toUpperCase() };
  return { id };
}

export function resolveSelectionById(
  database: FreezerDatabase,
  id: string | undefined,
  rawCell: string | undefined
): ResolvedSelection {
  const empty: ResolvedSelection = {
    freezer: null,
    shelf: null,
    rack: null,
    drawer: null,
    box: null,
    cellKey: null,
    notFound: false,
  };
  if (!id) return empty;

  const box = database.boxes.find((b) => b.id === id) ?? null;
  if (box) {
    const drawer = database.drawers.find((d) => d.id === box.drawerId) ?? null;
    const rack = drawer
      ? (database.racks.find((r) => r.id === drawer.rackId) ?? null)
      : null;
    const shelf = rack
      ? (database.shelves.find((s) => s.id === rack.shelfId) ?? null)
      : null;
    const freezer = shelf
      ? (database.freezers.find((f) => f.id === shelf.freezerId) ?? null)
      : null;
    const normalizedCell = rawCell ? rawCell.toUpperCase() : null;
    const cellKey =
      normalizedCell && CELL_KEY_PATTERN.test(normalizedCell)
        ? normalizedCell
        : null;
    return { freezer, shelf, rack, drawer, box, cellKey, notFound: false };
  }

  const drawer = database.drawers.find((d) => d.id === id) ?? null;
  if (drawer) {
    const rack = database.racks.find((r) => r.id === drawer.rackId) ?? null;
    const shelf = rack
      ? (database.shelves.find((s) => s.id === rack.shelfId) ?? null)
      : null;
    const freezer = shelf
      ? (database.freezers.find((f) => f.id === shelf.freezerId) ?? null)
      : null;
    return { ...empty, freezer, shelf, rack, drawer };
  }

  const rack = database.racks.find((r) => r.id === id) ?? null;
  if (rack) {
    const shelf = database.shelves.find((s) => s.id === rack.shelfId) ?? null;
    const freezer = shelf
      ? (database.freezers.find((f) => f.id === shelf.freezerId) ?? null)
      : null;
    return { ...empty, freezer, shelf, rack };
  }

  const shelf = database.shelves.find((s) => s.id === id) ?? null;
  if (shelf) {
    const freezer =
      database.freezers.find((f) => f.id === shelf.freezerId) ?? null;
    return { ...empty, freezer, shelf };
  }

  const freezer = database.freezers.find((f) => f.id === id) ?? null;
  if (freezer) {
    return { ...empty, freezer };
  }

  return { ...empty, notFound: true };
}

function hasAppsScriptHistory(): boolean {
  // Use `typeof` because bare `google?.script` throws a `ReferenceError`
  // outside Apps Script where `google` is undeclared.
  return (
    typeof google !== "undefined" &&
    Boolean(google.script?.url && google.script?.history)
  );
}

function normalizeHashPath(rawHash: string): string {
  const trimmed = rawHash.replace(/^#/, "").trim();
  if (!trimmed || trimmed === "/") return "/";
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

function toAppsScriptHash(hashPath: string): string {
  return hashPath === "/" ? "" : hashPath;
}
