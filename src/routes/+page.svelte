<script lang="ts">
  import { CircleAlert, RefreshCw } from "@lucide/svelte";
  import { onMount } from "svelte";

  import BoxDetails from "$components/BoxDetails.svelte";
  import BreadcrumbNav, {
    type BreadcrumbLevel,
  } from "$components/BreadcrumbNav.svelte";
  import EntityGrid, {
    type EntityCardItem,
  } from "$components/EntityGrid.svelte";
  import { fetchDatabase } from "$lib/api";
  import type { Box, FreezerDatabase } from "$lib/types";

  let database = $state<FreezerDatabase | null>(null);
  let isLoading = $state(true);
  let errorMessage = $state<string | null>(null);

  let selectedFreezerId = $state<string | null>(null);
  let selectedShelfId = $state<string | null>(null);
  let selectedRackId = $state<string | null>(null);
  let selectedDrawerId = $state<string | null>(null);
  let selectedBoxId = $state<string | null>(null);

  function formatCount(
    count: number,
    singular: string,
    plural: string
  ): string {
    return `${count} ${count === 1 ? singular : plural}`;
  }

  function summarizeBoxContent(box: Box): string {
    const filledCells = box.grid.reduce(
      (total, row) =>
        total + row.filter((cell) => cell.trim().length > 0).length,
      0
    );
    const hasOverride = box.override.trim().length > 0;
    if (hasOverride && filledCells > 0) {
      return `Override + ${filledCells} / 81 filled`;
    }
    if (hasOverride) return "Whole-box override";
    if (filledCells > 0) return `${filledCells} / 81 filled`;
    return "Empty";
  }

  async function loadDatabase() {
    isLoading = true;
    errorMessage = null;
    try {
      const data = await fetchDatabase();
      database = data;

      // Drop any selection whose ID no longer exists after a refresh.
      if (
        selectedFreezerId &&
        !data.freezers.some((f) => f.id === selectedFreezerId)
      ) {
        resetSelection();
      } else if (
        selectedShelfId &&
        !data.shelves.some((s) => s.id === selectedShelfId)
      ) {
        selectedShelfId = null;
        selectedRackId = null;
        selectedDrawerId = null;
        selectedBoxId = null;
      } else if (
        selectedRackId &&
        !data.racks.some((r) => r.id === selectedRackId)
      ) {
        selectedRackId = null;
        selectedDrawerId = null;
        selectedBoxId = null;
      } else if (
        selectedDrawerId &&
        !data.drawers.some((d) => d.id === selectedDrawerId)
      ) {
        selectedDrawerId = null;
        selectedBoxId = null;
      } else if (
        selectedBoxId &&
        !data.boxes.some((b) => b.id === selectedBoxId)
      ) {
        selectedBoxId = null;
      }
    } catch (error) {
      errorMessage =
        error instanceof Error
          ? error.message
          : String(error ?? "Unknown error");
    } finally {
      isLoading = false;
    }
  }

  onMount(() => {
    void loadDatabase();
  });

  function resetSelection() {
    selectedFreezerId = null;
    selectedShelfId = null;
    selectedRackId = null;
    selectedDrawerId = null;
    selectedBoxId = null;
  }

  function clearShelf() {
    selectedShelfId = null;
    selectedRackId = null;
    selectedDrawerId = null;
    selectedBoxId = null;
  }

  function clearRack() {
    selectedRackId = null;
    selectedDrawerId = null;
    selectedBoxId = null;
  }

  function clearDrawer() {
    selectedDrawerId = null;
    selectedBoxId = null;
  }

  function clearBox() {
    selectedBoxId = null;
  }

  function selectFreezer(id: string) {
    selectedFreezerId = id;
    clearShelf();
  }

  function selectShelf(id: string) {
    selectedShelfId = id;
    clearRack();
  }

  function selectRack(id: string) {
    selectedRackId = id;
    clearDrawer();
  }

  function selectDrawer(id: string) {
    selectedDrawerId = id;
    clearBox();
  }

  function selectBox(id: string) {
    selectedBoxId = id;
  }

  const shelvesForFreezer = $derived(
    database && selectedFreezerId
      ? database.shelves.filter((s) => s.freezerId === selectedFreezerId)
      : []
  );

  const racksForShelf = $derived(
    database && selectedShelfId
      ? database.racks.filter((r) => r.shelfId === selectedShelfId)
      : []
  );

  const drawersForRack = $derived(
    database && selectedRackId
      ? database.drawers.filter((d) => d.rackId === selectedRackId)
      : []
  );

  const boxesForDrawer = $derived(
    database && selectedDrawerId
      ? database.boxes.filter((b) => b.drawerId === selectedDrawerId)
      : []
  );

  const selectedFreezer = $derived(
    database?.freezers.find((f) => f.id === selectedFreezerId) ?? null
  );
  const selectedShelf = $derived(
    shelvesForFreezer.find((s) => s.id === selectedShelfId) ?? null
  );
  const selectedRack = $derived(
    racksForShelf.find((r) => r.id === selectedRackId) ?? null
  );
  const selectedDrawer = $derived(
    drawersForRack.find((d) => d.id === selectedDrawerId) ?? null
  );
  const selectedBox = $derived(
    boxesForDrawer.find((b) => b.id === selectedBoxId) ?? null
  );

  const breadcrumbLevels = $derived.by<BreadcrumbLevel[]>(() => {
    if (!database) return [];
    const levels: BreadcrumbLevel[] = [];

    if (selectedFreezer) {
      levels.push({
        key: "freezer",
        label: selectedFreezer.name || `Freezer ${selectedFreezer.number}`,
        allLabel: "All Freezers",
        selectedId: selectedFreezer.id,
        options: database.freezers.map((freezer) => {
          const shelfCount = database!.shelves.filter(
            (s) => s.freezerId === freezer.id
          ).length;
          const baseLabel = freezer.name || `Freezer ${freezer.number}`;
          const count = formatCount(shelfCount, "shelf", "shelves");
          return {
            id: freezer.id,
            label: `${baseLabel} (${count})`,
            sublabel: freezer.name ? `Freezer ${freezer.number}` : undefined,
          };
        }),
        onSelect: selectFreezer,
        onSelectAll: resetSelection,
      });
    }

    if (selectedShelf) {
      levels.push({
        key: "shelf",
        label: `Shelf ${selectedShelf.number}`,
        allLabel: "All Shelves",
        selectedId: selectedShelf.id,
        options: shelvesForFreezer.map((shelf) => {
          const rackCount = database!.racks.filter(
            (r) => r.shelfId === shelf.id
          ).length;
          const count = formatCount(rackCount, "rack", "racks");
          return {
            id: shelf.id,
            label: `Shelf ${shelf.number} (${count})`,
          };
        }),
        onSelect: selectShelf,
        onSelectAll: clearShelf,
      });
    }

    if (selectedRack) {
      levels.push({
        key: "rack",
        label: `Rack ${selectedRack.number}`,
        allLabel: "All Racks",
        selectedId: selectedRack.id,
        options: racksForShelf.map((rack) => {
          const drawerCount = database!.drawers.filter(
            (d) => d.rackId === rack.id
          ).length;
          const count = formatCount(drawerCount, "drawer", "drawers");
          return {
            id: rack.id,
            label: `Rack ${rack.number} (${count})`,
          };
        }),
        onSelect: selectRack,
        onSelectAll: clearRack,
      });
    }

    if (selectedDrawer) {
      levels.push({
        key: "drawer",
        label: `Drawer ${selectedDrawer.number}`,
        allLabel: "All Drawers",
        selectedId: selectedDrawer.id,
        options: drawersForRack.map((drawer) => {
          const boxCount = database!.boxes.filter(
            (b) => b.drawerId === drawer.id
          ).length;
          const count = formatCount(boxCount, "box", "boxes");
          return {
            id: drawer.id,
            label: `Drawer ${drawer.number} (${count})`,
          };
        }),
        onSelect: selectDrawer,
        onSelectAll: clearDrawer,
      });
    }

    if (selectedBox) {
      levels.push({
        key: "box",
        label: selectedBox.name || `Box ${selectedBox.number}`,
        allLabel: "All Boxes",
        selectedId: selectedBox.id,
        options: boxesForDrawer.map((box) => {
          const baseLabel = box.name || `Box ${box.number}`;
          return {
            id: box.id,
            label: `${baseLabel} (${summarizeBoxContent(box)})`,
            sublabel:
              [box.name ? `Box ${box.number}` : null, box.owner || null]
                .filter((part): part is string => Boolean(part))
                .join(" · ") || undefined,
          };
        }),
        onSelect: selectBox,
        onSelectAll: clearBox,
      });
    }

    return levels;
  });

  const currentGrid = $derived.by<{
    title: string;
    items: EntityCardItem[];
    emptyMessage: string;
    onSelect: (id: string) => void;
  } | null>(() => {
    if (!database || selectedBox) return null;

    if (!selectedFreezer) {
      return {
        title: "Freezers",
        emptyMessage: "No freezers found in this spreadsheet.",
        onSelect: selectFreezer,
        items: database.freezers.map((freezer) => {
          const shelfCount = database!.shelves.filter(
            (s) => s.freezerId === freezer.id
          ).length;
          return {
            id: freezer.id,
            label: freezer.name || `Freezer ${freezer.number}`,
            sublabel: freezer.name ? `Freezer ${freezer.number}` : undefined,
            meta: formatCount(shelfCount, "shelf", "shelves"),
          };
        }),
      };
    }

    if (!selectedShelf) {
      return {
        title: "Shelves",
        emptyMessage: "No shelves in this freezer.",
        onSelect: selectShelf,
        items: shelvesForFreezer.map((shelf) => {
          const rackCount = database!.racks.filter(
            (r) => r.shelfId === shelf.id
          ).length;
          return {
            id: shelf.id,
            label: `Shelf ${shelf.number}`,
            meta: formatCount(rackCount, "rack", "racks"),
          };
        }),
      };
    }

    if (!selectedRack) {
      return {
        title: "Racks",
        emptyMessage: "No racks on this shelf.",
        onSelect: selectRack,
        items: racksForShelf.map((rack) => {
          const drawerCount = database!.drawers.filter(
            (d) => d.rackId === rack.id
          ).length;
          return {
            id: rack.id,
            label: `Rack ${rack.number}`,
            meta: formatCount(drawerCount, "drawer", "drawers"),
          };
        }),
      };
    }

    if (!selectedDrawer) {
      return {
        title: "Drawers",
        emptyMessage: "No drawers in this rack.",
        onSelect: selectDrawer,
        items: drawersForRack.map((drawer) => {
          const boxCount = database!.boxes.filter(
            (b) => b.drawerId === drawer.id
          ).length;
          return {
            id: drawer.id,
            label: `Drawer ${drawer.number}`,
            meta: formatCount(boxCount, "box", "boxes"),
          };
        }),
      };
    }

    return {
      title: "Boxes",
      emptyMessage: "No boxes in this drawer.",
      onSelect: selectBox,
      items: boxesForDrawer.map((box) => ({
        id: box.id,
        label: box.name || `Box ${box.number}`,
        sublabel:
          [
            box.name ? `Box ${box.number}` : null,
            box.owner ? `Owner: ${box.owner}` : null,
          ]
            .filter((part): part is string => Boolean(part))
            .join(" · ") || undefined,
        tags: box.categories,
        meta: summarizeBoxContent(box),
      })),
    };
  });
</script>

<svelte:head>
  <title>Devlin Lab -80ºC Freezers</title>
</svelte:head>

<div class="flex flex-col gap-5">
  <header
    class="border-border flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between"
  >
    <div>
      <h1 class="text-foreground text-3xl font-bold tracking-tight">
        Devlin Lab -80ºC Freezers
      </h1>
      {#if database?.spreadsheetName}
        <p class="text-muted-foreground mt-1 text-sm">
          {database.spreadsheetName}
        </p>
      {/if}
    </div>

    <button
      type="button"
      disabled={isLoading}
      class="border-border bg-card text-foreground hover:bg-accent inline-flex cursor-pointer items-center gap-2 self-start rounded-md border px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto"
      onclick={() => void loadDatabase()}
    >
      <RefreshCw class={isLoading ? "animate-spin" : ""} />
      {isLoading ? "Loading..." : "Refresh"}
    </button>
  </header>

  {#if errorMessage}
    <div
      role="alert"
      class="border-destructive/40 bg-destructive/10 text-destructive flex items-start justify-between gap-3 rounded-lg border p-4 text-sm"
    >
      <div class="flex items-start gap-2.5">
        <CircleAlert class="mt-0.5 shrink-0" />
        <div>
          <p class="font-semibold">Failed to load spreadsheet data</p>
          <p class="mt-0.5">{errorMessage}</p>
        </div>
      </div>
      <button
        type="button"
        class="border-destructive/40 hover:bg-destructive/10 shrink-0 cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium"
        onclick={() => void loadDatabase()}
      >
        Retry
      </button>
    </div>
  {:else if isLoading && !database}
    <div
      class="border-border bg-card text-muted-foreground flex items-center justify-center gap-2.5 rounded-lg border p-12 text-sm"
    >
      <RefreshCw class="animate-spin" />
      Loading freezer inventory...
    </div>
  {:else if database}
    {#if breadcrumbLevels.length > 0}
      <BreadcrumbNav levels={breadcrumbLevels} />
    {/if}

    {#if selectedBox}
      <BoxDetails box={selectedBox} />
    {:else if currentGrid}
      <EntityGrid
        title={currentGrid.title}
        items={currentGrid.items}
        emptyMessage={currentGrid.emptyMessage}
        onSelect={currentGrid.onSelect}
      />
    {/if}
  {/if}
</div>
