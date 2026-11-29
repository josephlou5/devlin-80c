import type { FreezerDatabase } from "$lib/types";

class BrowseState {
  freezerId = $state<string | null>(null);
  shelfId = $state<string | null>(null);
  rackId = $state<string | null>(null);
  drawerId = $state<string | null>(null);
  boxId = $state<string | null>(null);
  cellKey = $state<string | null>(null);

  reset(): void {
    this.freezerId = null;
    this.clearShelf();
  }

  clearShelf(): void {
    this.shelfId = null;
    this.clearRack();
  }

  clearRack(): void {
    this.rackId = null;
    this.clearDrawer();
  }

  clearDrawer(): void {
    this.drawerId = null;
    this.clearBox();
  }

  clearBox(): void {
    this.boxId = null;
    this.cellKey = null;
  }

  selectFreezer(id: string): void {
    this.freezerId = id;
    this.clearShelf();
  }

  selectShelf(id: string): void {
    this.shelfId = id;
    this.clearRack();
  }

  selectRack(id: string): void {
    this.rackId = id;
    this.clearDrawer();
  }

  selectDrawer(id: string): void {
    this.drawerId = id;
    this.clearBox();
  }

  selectBox(id: string, cellKey: string | null = null): void {
    this.boxId = id;
    this.cellKey = cellKey;
  }

  /**
   * Resolves a box's full ancestry (`drawer -> rack -> shelf -> freezer`) and
   * updates the browse selection so the Browse view opens directly on that box.
   */
  openBox(
    database: FreezerDatabase,
    boxId: string,
    cellKey: string | null = null
  ): boolean {
    const box = database.boxes.find((b) => b.id === boxId);
    if (!box) return false;
    const drawer = database.drawers.find((d) => d.id === box.drawerId);
    const rack = drawer
      ? database.racks.find((r) => r.id === drawer.rackId)
      : undefined;
    const shelf = rack
      ? database.shelves.find((s) => s.id === rack.shelfId)
      : undefined;
    const freezer = shelf
      ? database.freezers.find((f) => f.id === shelf.freezerId)
      : undefined;
    if (!drawer || !rack || !shelf || !freezer) return false;

    this.freezerId = freezer.id;
    this.shelfId = shelf.id;
    this.rackId = rack.id;
    this.drawerId = drawer.id;
    this.boxId = box.id;
    this.cellKey = cellKey;
    return true;
  }

  /**
   * Drops any selected IDs that no longer exist after refreshing the sheet.
   */
  reconcile(database: FreezerDatabase): void {
    if (
      this.freezerId &&
      !database.freezers.some((f) => f.id === this.freezerId)
    ) {
      this.reset();
    } else if (
      this.shelfId &&
      !database.shelves.some((s) => s.id === this.shelfId)
    ) {
      this.clearShelf();
    } else if (
      this.rackId &&
      !database.racks.some((r) => r.id === this.rackId)
    ) {
      this.clearRack();
    } else if (
      this.drawerId &&
      !database.drawers.some((d) => d.id === this.drawerId)
    ) {
      this.clearDrawer();
    } else if (this.boxId && !database.boxes.some((b) => b.id === this.boxId)) {
      this.clearBox();
    }
  }
}

export const browseState = new BrowseState();
