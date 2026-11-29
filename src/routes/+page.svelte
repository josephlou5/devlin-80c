<script lang="ts">
  import BoxDetails from "$components/BoxDetails.svelte";
  import BreadcrumbNav, {
    type BreadcrumbLevel,
  } from "$components/BreadcrumbNav.svelte";
  import EntityGrid, {
    type EntityCardItem,
  } from "$components/EntityGrid.svelte";
  import { db } from "$lib/database.svelte";
  import { browseState } from "$lib/navigation.svelte";
  import { summarizeBoxContent } from "$lib/search";

  function formatCount(
    count: number,
    singular: string,
    plural: string
  ): string {
    return `${count} ${count === 1 ? singular : plural}`;
  }

  const database = $derived(db.data);

  const shelvesForFreezer = $derived(
    database && browseState.freezerId
      ? database.shelves.filter((s) => s.freezerId === browseState.freezerId)
      : []
  );

  const racksForShelf = $derived(
    database && browseState.shelfId
      ? database.racks.filter((r) => r.shelfId === browseState.shelfId)
      : []
  );

  const drawersForRack = $derived(
    database && browseState.rackId
      ? database.drawers.filter((d) => d.rackId === browseState.rackId)
      : []
  );

  const boxesForDrawer = $derived(
    database && browseState.drawerId
      ? database.boxes.filter((b) => b.drawerId === browseState.drawerId)
      : []
  );

  const selectedFreezer = $derived(
    database?.freezers.find((f) => f.id === browseState.freezerId) ?? null
  );
  const selectedShelf = $derived(
    shelvesForFreezer.find((s) => s.id === browseState.shelfId) ?? null
  );
  const selectedRack = $derived(
    racksForShelf.find((r) => r.id === browseState.rackId) ?? null
  );
  const selectedDrawer = $derived(
    drawersForRack.find((d) => d.id === browseState.drawerId) ?? null
  );
  const selectedBox = $derived(
    boxesForDrawer.find((b) => b.id === browseState.boxId) ?? null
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
        onSelect: (id) => browseState.selectFreezer(id),
        onSelectAll: () => browseState.reset(),
      });
    }

    if (selectedShelf) {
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
        onSelect: (id) => browseState.selectShelf(id),
        onSelectAll: () => browseState.clearShelf(),
      });
    }

    if (selectedRack) {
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
        onSelect: (id) => browseState.selectRack(id),
        onSelectAll: () => browseState.clearRack(),
      });
    }

    if (selectedDrawer) {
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
        onSelect: (id) => browseState.selectDrawer(id),
        onSelectAll: () => browseState.clearDrawer(),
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
        onSelect: (id) => browseState.selectBox(id),
        onSelectAll: () => browseState.clearBox(),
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
        onSelect: (id) => browseState.selectFreezer(id),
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
        onSelect: (id) => browseState.selectShelf(id),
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
        onSelect: (id) => browseState.selectRack(id),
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
        onSelect: (id) => browseState.selectDrawer(id),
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
      onSelect: (id) => browseState.selectBox(id),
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

{#if breadcrumbLevels.length > 0}
  <BreadcrumbNav levels={breadcrumbLevels} />
{/if}

{#if selectedBox}
  <BoxDetails box={selectedBox} bind:selectedCellKey={browseState.cellKey} />
{:else if currentGrid}
  <EntityGrid
    title={currentGrid.title}
    items={currentGrid.items}
    emptyMessage={currentGrid.emptyMessage}
    onSelect={currentGrid.onSelect}
  />
{/if}
