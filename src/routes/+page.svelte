<script lang="ts">
  import { ChevronRight, CircleAlert, RefreshCw } from "@lucide/svelte";
  import { onMount } from "svelte";

  import BoxDetails from "$components/BoxDetails.svelte";
  import CascadeColumn, {
    type CascadeItem,
  } from "$components/CascadeColumn.svelte";
  import { fetchDatabase } from "$lib/api";
  import type { FreezerDatabase } from "$lib/types";

  let database = $state<FreezerDatabase | null>(null);
  let isLoading = $state(true);
  let errorMessage = $state<string | null>(null);

  let selectedFreezerId = $state<string | null>(null);
  let selectedShelfId = $state<string | null>(null);
  let selectedRackId = $state<string | null>(null);
  let selectedDrawerId = $state<string | null>(null);
  let selectedBoxId = $state<string | null>(null);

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
        selectedFreezerId = null;
        selectedShelfId = null;
        selectedRackId = null;
        selectedDrawerId = null;
        selectedBoxId = null;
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

  function selectFreezer(id: string) {
    if (selectedFreezerId === id) return;
    selectedFreezerId = id;
    selectedShelfId = null;
    selectedRackId = null;
    selectedDrawerId = null;
    selectedBoxId = null;
  }

  function selectShelf(id: string) {
    if (selectedShelfId === id) return;
    selectedShelfId = id;
    selectedRackId = null;
    selectedDrawerId = null;
    selectedBoxId = null;
  }

  function selectRack(id: string) {
    if (selectedRackId === id) return;
    selectedRackId = id;
    selectedDrawerId = null;
    selectedBoxId = null;
  }

  function selectDrawer(id: string) {
    if (selectedDrawerId === id) return;
    selectedDrawerId = id;
    selectedBoxId = null;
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

  const freezerItems = $derived<CascadeItem[]>(
    (database?.freezers ?? []).map((freezer) => ({
      id: freezer.id,
      label: freezer.name || `Freezer ${freezer.number}`,
      sublabel: freezer.name ? `Freezer ${freezer.number}` : undefined,
      badge: freezer.id,
    }))
  );

  const shelfItems = $derived<CascadeItem[]>(
    shelvesForFreezer.map((shelf) => ({
      id: shelf.id,
      label: `Shelf ${shelf.number}`,
      badge: shelf.id,
    }))
  );

  const rackItems = $derived<CascadeItem[]>(
    racksForShelf.map((rack) => ({
      id: rack.id,
      label: `Rack ${rack.number}`,
      badge: rack.id,
    }))
  );

  const drawerItems = $derived<CascadeItem[]>(
    drawersForRack.map((drawer) => ({
      id: drawer.id,
      label: `Drawer ${drawer.number}`,
      badge: drawer.id,
    }))
  );

  const boxItems = $derived<CascadeItem[]>(
    boxesForDrawer.map((box) => ({
      id: box.id,
      label: box.name || `Box ${box.number}`,
      sublabel: box.owner || undefined,
      badge: `B${box.number}`,
    }))
  );

  const locationPath = $derived(
    [
      selectedFreezer
        ? selectedFreezer.name
          ? `${selectedFreezer.id} (${selectedFreezer.name})`
          : selectedFreezer.id
        : null,
      selectedShelf ? `Shelf ${selectedShelf.number}` : null,
      selectedRack ? `Rack ${selectedRack.number}` : null,
      selectedDrawer ? `Drawer ${selectedDrawer.number}` : null,
    ]
      .filter((part): part is string => Boolean(part))
      .join(" > ")
  );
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
    {#if selectedFreezer}
      <nav
        aria-label="Selected location"
        class="text-muted-foreground flex flex-wrap items-center gap-1.5 text-sm"
      >
        <button
          type="button"
          class="text-foreground cursor-pointer font-medium hover:underline"
          onclick={() => {
            selectedShelfId = null;
            selectedRackId = null;
            selectedDrawerId = null;
            selectedBoxId = null;
          }}
        >
          {selectedFreezer.name || selectedFreezer.id}
        </button>

        {#if selectedShelf}
          <ChevronRight class="text-muted-foreground" />
          <button
            type="button"
            class="text-foreground cursor-pointer font-medium hover:underline"
            onclick={() => {
              selectedRackId = null;
              selectedDrawerId = null;
              selectedBoxId = null;
            }}
          >
            Shelf {selectedShelf.number}
          </button>
        {/if}

        {#if selectedRack}
          <ChevronRight class="text-muted-foreground" />
          <button
            type="button"
            class="text-foreground cursor-pointer font-medium hover:underline"
            onclick={() => {
              selectedDrawerId = null;
              selectedBoxId = null;
            }}
          >
            Rack {selectedRack.number}
          </button>
        {/if}

        {#if selectedDrawer}
          <ChevronRight class="text-muted-foreground" />
          <button
            type="button"
            class="text-foreground cursor-pointer font-medium hover:underline"
            onclick={() => {
              selectedBoxId = null;
            }}
          >
            Drawer {selectedDrawer.number}
          </button>
        {/if}

        {#if selectedBox}
          <ChevronRight class="text-muted-foreground" />
          <span class="text-foreground font-semibold">
            {selectedBox.name || `Box ${selectedBox.number}`}
          </span>
        {/if}
      </nav>
    {/if}

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <CascadeColumn
        title="Freezers"
        items={freezerItems}
        selectedId={selectedFreezerId}
        emptyMessage="No freezers found"
        onSelect={selectFreezer}
      />
      <CascadeColumn
        title="Shelves"
        items={shelfItems}
        selectedId={selectedShelfId}
        disabled={!selectedFreezerId}
        emptyMessage={selectedFreezerId
          ? "No shelves in this freezer"
          : "Select a freezer"}
        onSelect={selectShelf}
      />
      <CascadeColumn
        title="Racks"
        items={rackItems}
        selectedId={selectedRackId}
        disabled={!selectedShelfId}
        emptyMessage={selectedShelfId
          ? "No racks on this shelf"
          : "Select a shelf"}
        onSelect={selectRack}
      />
      <CascadeColumn
        title="Drawers"
        items={drawerItems}
        selectedId={selectedDrawerId}
        disabled={!selectedRackId}
        emptyMessage={selectedRackId
          ? "No drawers in this rack"
          : "Select a rack"}
        onSelect={selectDrawer}
      />
      <CascadeColumn
        title="Boxes"
        items={boxItems}
        selectedId={selectedBoxId}
        disabled={!selectedDrawerId}
        emptyMessage={selectedDrawerId
          ? "No boxes in this drawer"
          : "Select a drawer"}
        onSelect={selectBox}
      />
    </div>

    {#if selectedBox}
      <BoxDetails box={selectedBox} {locationPath} />
    {:else}
      <div
        class="border-border text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm"
      >
        Select a freezer, shelf, rack, drawer, and box above to view its
        contents.
      </div>
    {/if}
  {/if}
</div>
