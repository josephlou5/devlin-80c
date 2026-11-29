<script lang="ts">
  import { cubicOut } from "svelte/easing";
  import { fly } from "svelte/transition";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import AddEntityDialog from "$components/AddEntityDialog.svelte";
  import BoxDetails from "$components/BoxDetails.svelte";
  import BreadcrumbNav, {
    type BreadcrumbLevel,
  } from "$components/BreadcrumbNav.svelte";
  import EditFreezerDialog from "$components/EditFreezerDialog.svelte";
  import EntityGrid, {
    type EntityCardItem,
  } from "$components/EntityGrid.svelte";
  import { db } from "$lib/database.svelte";
  import {
    makeBrowseParams,
    navState,
    resolveSelectionById,
  } from "$lib/navigation.svelte";
  import { getAvailableOwners, summarizeBoxContent } from "$lib/search";
  import {
    type EntityKind,
    type Freezer,
    getNextEntityNumber,
  } from "$lib/types";

  let isAddDialogOpen = $state(false);
  let editingFreezer = $state<Freezer | null>(null);

  function formatCount(
    count: number,
    singular: string,
    plural: string
  ): string {
    return `${count} ${count === 1 ? singular : plural}`;
  }

  function navigateTo(
    id?: string | null,
    cell?: string | null,
    options?: { keepFocus?: boolean; noScroll?: boolean }
  ) {
    void goto(resolve("/[[id]]/[[cell]]", makeBrowseParams(id, cell)), options);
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
    kind: EntityKind;
    parentId?: string;
    parentPath: string[];
    nextNumber: number;
    title: string;
    addLabel: string;
    editLabel?: string;
    onEdit?: () => void;
    items: EntityCardItem[];
    emptyMessage: string;
    onSelect: (id: string) => void;
  } | null>(() => {
    if (!database || selectedBox || selection?.notFound) return null;

    if (!selectedFreezer) {
      return {
        kind: "freezer",
        parentPath: [],
        nextNumber: getNextEntityNumber(database.freezers.map((f) => f.number)),
        title: "Freezers",
        addLabel: "Add Freezer",
        emptyMessage: "No freezers found in this spreadsheet.",
        onSelect: (id) => navigateTo(id),
        items: database.freezers.map((freezer) => {
          const shelfCount = database.shelves.filter(
            (s) => s.freezerId === freezer.id
          ).length;
          const displayLabel = freezer.name || `Freezer ${freezer.number}`;
          return {
            id: freezer.id,
            label: displayLabel,
            sublabel: freezer.name ? `Freezer ${freezer.number}` : undefined,
            meta: formatCount(shelfCount, "shelf", "shelves"),
            editAriaLabel: `Edit ${displayLabel}`,
            onEdit: () => (editingFreezer = freezer),
          };
        }),
      };
    }

    const freezerLabel =
      selectedFreezer.name || `Freezer ${selectedFreezer.number}`;

    if (!selectedShelf) {
      return {
        kind: "shelf",
        parentId: selectedFreezer.id,
        parentPath: [freezerLabel],
        nextNumber: getNextEntityNumber(shelvesForFreezer.map((s) => s.number)),
        title: "Shelves",
        addLabel: "Add Shelf",
        editLabel: "Edit Freezer",
        onEdit: () => (editingFreezer = selectedFreezer),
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
        kind: "rack",
        parentId: selectedShelf.id,
        parentPath: [freezerLabel, `Shelf ${selectedShelf.number}`],
        nextNumber: getNextEntityNumber(racksForShelf.map((r) => r.number)),
        title: "Racks",
        addLabel: "Add Rack",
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
        kind: "drawer",
        parentId: selectedRack.id,
        parentPath: [
          freezerLabel,
          `Shelf ${selectedShelf.number}`,
          `Rack ${selectedRack.number}`,
        ],
        nextNumber: getNextEntityNumber(drawersForRack.map((d) => d.number)),
        title: "Drawers",
        addLabel: "Add Drawer",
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
      kind: "box",
      parentId: selectedDrawer.id,
      parentPath: [
        freezerLabel,
        `Shelf ${selectedShelf.number}`,
        `Rack ${selectedRack.number}`,
        `Drawer ${selectedDrawer.number}`,
      ],
      nextNumber: getNextEntityNumber(boxesForDrawer.map((b) => b.number)),
      title: "Boxes",
      addLabel: "Add Box",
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

  const existingOwners = $derived(
    database ? getAvailableOwners(database).owners : []
  );

  $effect(() => {
    // Close open dialogs when navigating to another layer.
    void page.params.id;
    isAddDialogOpen = false;
    editingFreezer = null;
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

  {#if selectedBox && database}
    {#key selectedBox.id}
      <div in:fly={{ y: 10, duration: 200, easing: cubicOut }}>
        <BoxDetails
          box={selectedBox}
          {selectedCellKey}
          {existingOwners}
          existingCategories={database.categories}
          onSelectCell={(nextCell) =>
            navigateTo(selectedBox.id, nextCell, {
              keepFocus: true,
              noScroll: true,
            })}
        />
      </div>
    {/key}
  {:else if currentGrid}
    {#key `${currentGrid.kind}:${currentGrid.parentId ?? ""}`}
      <div in:fly={{ y: 8, duration: 180, easing: cubicOut }}>
        <EntityGrid
          title={currentGrid.title}
          items={currentGrid.items}
          emptyMessage={currentGrid.emptyMessage}
          onSelect={currentGrid.onSelect}
          addLabel={currentGrid.addLabel}
          onAdd={() => (isAddDialogOpen = true)}
          editLabel={currentGrid.editLabel}
          onEdit={currentGrid.onEdit}
        />
      </div>
    {/key}

    {#if isAddDialogOpen && database}
      <AddEntityDialog
        kind={currentGrid.kind}
        parentId={currentGrid.parentId}
        parentPath={currentGrid.parentPath}
        nextNumber={currentGrid.nextNumber}
        {existingOwners}
        existingCategories={database.categories}
        onClose={() => (isAddDialogOpen = false)}
        onCreated={(createdId) => {
          isAddDialogOpen = false;
          navigateTo(createdId);
        }}
      />
    {/if}

    {#if editingFreezer}
      <EditFreezerDialog
        freezer={editingFreezer}
        onClose={() => (editingFreezer = null)}
        onSaved={() => (editingFreezer = null)}
      />
    {/if}
  {/if}
{/if}
