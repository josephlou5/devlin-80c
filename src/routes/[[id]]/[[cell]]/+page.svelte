<script lang="ts">
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import BoxDetails from "$components/BoxDetails.svelte";
  import BreadcrumbNav, {
    type BreadcrumbLevel,
  } from "$components/BreadcrumbNav.svelte";
  import EntityGrid, {
    type EntityCardItem,
  } from "$components/EntityGrid.svelte";
  import { db } from "$lib/database.svelte";
  import {
    makeBrowseParams,
    navState,
    resolveSelectionById,
  } from "$lib/navigation.svelte";
  import { summarizeBoxContent } from "$lib/search";

  function formatCount(
    count: number,
    singular: string,
    plural: string
  ): string {
    return `${count} ${count === 1 ? singular : plural}`;
  }

  function navigateTo(id?: string | null, cell?: string | null) {
    void goto(resolve("/[[id]]/[[cell]]", makeBrowseParams(id, cell)));
  }

  const database = $derived(db.data);

  const selection = $derived(
    database
      ? resolveSelectionById(database, page.params.id, page.params.cell)
      : null
  );

  const selectedFreezer = $derived(selection?.freezer ?? null);
  const selectedShelf = $derived(selection?.shelf ?? null);
  const selectedRack = $derived(selection?.rack ?? null);
  const selectedDrawer = $derived(selection?.drawer ?? null);
  const selectedBox = $derived(selection?.box ?? null);
  const selectedCellKey = $derived(selection?.cellKey ?? null);

  $effect(() => {
    navState.rememberBrowseParams(page.params.id, page.params.cell);
  });

  const shelvesForFreezer = $derived(
    database && selectedFreezer
      ? database.shelves.filter((s) => s.freezerId === selectedFreezer.id)
      : []
  );

  const racksForShelf = $derived(
    database && selectedShelf
      ? database.racks.filter((r) => r.shelfId === selectedShelf.id)
      : []
  );

  const drawersForRack = $derived(
    database && selectedRack
      ? database.drawers.filter((d) => d.rackId === selectedRack.id)
      : []
  );

  const boxesForDrawer = $derived(
    database && selectedDrawer
      ? database.boxes.filter((b) => b.drawerId === selectedDrawer.id)
      : []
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
          const shelfCount = database.shelves.filter(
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
        onSelect: (id) => navigateTo(id),
        onSelectAll: () => navigateTo(null),
      });
    }

    if (selectedShelf && selectedFreezer) {
      levels.push({
        key: "shelf",
        label: `Shelf ${selectedShelf.number}`,
        allLabel: "All Shelves",
        selectedId: selectedShelf.id,
        options: shelvesForFreezer.map((shelf) => {
          const rackCount = database.racks.filter(
            (r) => r.shelfId === shelf.id
          ).length;
          const count = formatCount(rackCount, "rack", "racks");
          return {
            id: shelf.id,
            label: `Shelf ${shelf.number} (${count})`,
          };
        }),
        onSelect: (id) => navigateTo(id),
        onSelectAll: () => navigateTo(selectedFreezer.id),
      });
    }

    if (selectedRack && selectedShelf) {
      levels.push({
        key: "rack",
        label: `Rack ${selectedRack.number}`,
        allLabel: "All Racks",
        selectedId: selectedRack.id,
        options: racksForShelf.map((rack) => {
          const drawerCount = database.drawers.filter(
            (d) => d.rackId === rack.id
          ).length;
          const count = formatCount(drawerCount, "drawer", "drawers");
          return {
            id: rack.id,
            label: `Rack ${rack.number} (${count})`,
          };
        }),
        onSelect: (id) => navigateTo(id),
        onSelectAll: () => navigateTo(selectedShelf.id),
      });
    }

    if (selectedDrawer && selectedRack) {
      levels.push({
        key: "drawer",
        label: `Drawer ${selectedDrawer.number}`,
        allLabel: "All Drawers",
        selectedId: selectedDrawer.id,
        options: drawersForRack.map((drawer) => {
          const boxCount = database.boxes.filter(
            (b) => b.drawerId === drawer.id
          ).length;
          const count = formatCount(boxCount, "box", "boxes");
          return {
            id: drawer.id,
            label: `Drawer ${drawer.number} (${count})`,
          };
        }),
        onSelect: (id) => navigateTo(id),
        onSelectAll: () => navigateTo(selectedRack.id),
      });
    }

    if (selectedBox && selectedDrawer) {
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
        onSelect: (id) => navigateTo(id),
        onSelectAll: () => navigateTo(selectedDrawer.id),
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
    if (!database || selectedBox || selection?.notFound) return null;

    if (!selectedFreezer) {
      return {
        title: "Freezers",
        emptyMessage: "No freezers found in this spreadsheet.",
        onSelect: (id) => navigateTo(id),
        items: database.freezers.map((freezer) => {
          const shelfCount = database.shelves.filter(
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
        onSelect: (id) => navigateTo(id),
        items: shelvesForFreezer.map((shelf) => {
          const rackCount = database.racks.filter(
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
        onSelect: (id) => navigateTo(id),
        items: racksForShelf.map((rack) => {
          const drawerCount = database.drawers.filter(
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
        onSelect: (id) => navigateTo(id),
        items: drawersForRack.map((drawer) => {
          const boxCount = database.boxes.filter(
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
      onSelect: (id) => navigateTo(id),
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

{#if selection?.notFound}
  <div
    class="border-border bg-card flex flex-col items-center gap-3 rounded-lg border p-10 text-center"
  >
    <p class="text-foreground text-sm font-medium">
      Could not find "{page.params.id}" in this spreadsheet.
    </p>
    <button
      type="button"
      class="border-border bg-background text-foreground hover:bg-accent cursor-pointer rounded-md border px-3 py-1.5 text-sm font-medium transition-colors"
      onclick={() => navigateTo(null)}
    >
      View all freezers
    </button>
  </div>
{:else}
  {#if breadcrumbLevels.length > 0}
    <BreadcrumbNav levels={breadcrumbLevels} />
  {/if}

  {#if selectedBox}
    <BoxDetails
      box={selectedBox}
      {selectedCellKey}
      onSelectCell={(nextCell) => navigateTo(selectedBox.id, nextCell)}
    />
  {:else if currentGrid}
    <EntityGrid
      title={currentGrid.title}
      items={currentGrid.items}
      emptyMessage={currentGrid.emptyMessage}
      onSelect={currentGrid.onSelect}
    />
  {/if}
{/if}
