<script lang="ts">
  import {
    Check,
    CircleAlert,
    LoaderCircle,
    Pencil,
    Plus,
    Save,
    Trash2,
    X,
  } from "@lucide/svelte";
  import { tick } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, slide } from "svelte/transition";

  import { resolve } from "$app/paths";
  import CategoryChip from "$components/CategoryChip.svelte";
  import ComboboxInput from "$components/ComboboxInput.svelte";
  import Tooltip from "$components/Tooltip.svelte";
  import { db } from "$lib/database.svelte";
  import { serializeSearchQuery } from "$lib/search";
  import { type Box, GRID_COLS, GRID_ROWS } from "$lib/types";
  import { unsavedChanges } from "$lib/unsavedChanges.svelte";

  interface Props {
    box: Box;
    selectedCellKey?: string | null;
    existingOwners?: string[];
    existingCategories?: string[];
    onSelectCell?: (cellKey: string | null) => void;
    canDelete?: boolean;
    deleteDisabledReason?: string;
    onDelete?: () => void;
  }

  let {
    box,
    selectedCellKey = $bindable<string | null>(null),
    existingOwners = [],
    existingCategories = [],
    onSelectCell,
    canDelete = true,
    deleteDisabledReason,
    onDelete,
  }: Props = $props();

  let pointerRow = $state<number | null>(null);
  let pointerCol = $state<number | null>(null);
  let focusedRow = $state<number | null>(null);
  let focusedCol = $state<number | null>(null);

  const hoveredRow = $derived(pointerRow ?? focusedRow);
  const hoveredCol = $derived(pointerCol ?? focusedCol);

  let isEditing = $state(false);
  let isSaving = $state(false);
  let saveError = $state<string | null>(null);
  let draftName = $state("");
  let draftOwner = $state("");
  let draftCategories = $state<string[]>([]);
  let customCategories = $state<string[]>([]);
  let newCategoryInput = $state("");
  let draftNotes = $state("");
  let draftOverride = $state("");
  let draftGrid = $state<string[][]>([]);

  const SAVED_NOTICE_MS = 3000;

  let isEditingOverride = $state(false);
  let inlineOverrideDraft = $state("");
  let isSavingOverride = $state(false);
  let overrideSaveError = $state<string | null>(null);
  let overrideJustSaved = $state(false);
  let overrideSavedTimer: ReturnType<typeof setTimeout> | null = null;
  let overrideTextareaEl = $state<HTMLTextAreaElement | null>(null);

  let inlineCellDraft = $state("");
  let isSavingCell = $state(false);
  let cellSaveError = $state<string | null>(null);
  let cellJustSavedKey = $state<string | null>(null);
  let cellSavedTimer: ReturnType<typeof setTimeout> | null = null;

  function clearSavedNotices() {
    if (overrideSavedTimer !== null) {
      clearTimeout(overrideSavedTimer);
      overrideSavedTimer = null;
    }
    if (cellSavedTimer !== null) {
      clearTimeout(cellSavedTimer);
      cellSavedTimer = null;
    }
    overrideJustSaved = false;
    cellJustSavedKey = null;
  }

  function flashOverrideSaved() {
    if (overrideSavedTimer !== null) {
      clearTimeout(overrideSavedTimer);
    }
    overrideJustSaved = true;
    overrideSavedTimer = setTimeout(() => {
      overrideJustSaved = false;
      overrideSavedTimer = null;
    }, SAVED_NOTICE_MS);
  }

  function flashCellSaved(cellKey: string) {
    if (cellSavedTimer !== null) {
      clearTimeout(cellSavedTimer);
    }
    cellJustSavedKey = cellKey;
    cellSavedTimer = setTimeout(() => {
      cellJustSavedKey = null;
      cellSavedTimer = null;
    }, SAVED_NOTICE_MS);
  }

  $effect(() => () => clearSavedNotices());

  function selectCell(nextKey: string | null) {
    if (isSavingCell || nextKey === selectedCellKey) return;
    const apply = () => {
      cellSaveError = null;
      selectedCellKey = nextKey;
      onSelectCell?.(nextKey);
    };
    if (isCellDirty || isOverrideDirty) {
      unsavedChanges.confirmDiscard(apply);
      return;
    }
    apply();
  }

  function clearPointerHover() {
    pointerRow = null;
    pointerCol = null;
  }

  function clearFocusHover() {
    focusedRow = null;
    focusedCol = null;
  }

  function clearHover() {
    clearPointerHover();
    clearFocusHover();
  }

  const sortedBoxCategories = $derived(
    [...box.categories].sort((a, b) => a.localeCompare(b))
  );

  function buildCategorySearchHref(category: string): string {
    const queryString = serializeSearchQuery({
      query: "",
      freezerId: "",
      owners: [],
      categories: [category],
    });
    return `${resolve("/search")}${queryString}`;
  }

  function startEditing() {
    draftName = box.name;
    draftOwner = box.owner;
    draftCategories = [...sortedBoxCategories];
    customCategories = [];
    newCategoryInput = "";
    draftNotes = box.notes;
    draftOverride = box.override;
    draftGrid = GRID_ROWS.map((_, r) =>
      GRID_COLS.map((__, c) => box.grid[r]?.[c] ?? "")
    );
    saveError = null;
    isEditingOverride = false;
    overrideSaveError = null;
    cellSaveError = null;
    isEditing = true;
  }

  function handleEditBoxClick() {
    if (isOverrideDirty || isCellDirty) {
      unsavedChanges.confirmDiscard(() => startEditing());
      return;
    }
    startEditing();
  }

  function handleDeleteBoxClick() {
    if (!onDelete) return;
    if (isOverrideDirty || isCellDirty) {
      unsavedChanges.confirmDiscard(() => onDelete());
      return;
    }
    onDelete();
  }

  function startInlineOverrideEdit() {
    if (isSavingOverride || isSavingCell) return;
    const open = () => {
      inlineOverrideDraft = box.override;
      overrideSaveError = null;
      isEditingOverride = true;
      void tick().then(() => {
        overrideTextareaEl?.focus();
      });
    };
    if (isCellDirty) {
      unsavedChanges.confirmDiscard(open);
      return;
    }
    open();
  }

  function cancelInlineOverrideEdit() {
    if (isSavingOverride) return;
    if (isOverrideDirty) {
      unsavedChanges.confirmDiscard(() => {
        isEditingOverride = false;
        overrideSaveError = null;
      });
      return;
    }
    isEditingOverride = false;
    overrideSaveError = null;
  }

  async function saveInlineOverride() {
    if (isSavingOverride || !isOverrideDirty) return;
    overrideSaveError = null;
    isSavingOverride = true;
    try {
      await db.updateEntity({
        kind: "box-override",
        id: box.id,
        override: inlineOverrideDraft.trim(),
      });
      isEditingOverride = false;
      flashOverrideSaved();
    } catch (error) {
      overrideSaveError =
        error instanceof Error
          ? error.message
          : String(error ?? "Failed to save override.");
    } finally {
      isSavingOverride = false;
    }
  }

  function cancelInlineCellEdit() {
    if (isSavingCell || !selectedCell) return;
    inlineCellDraft = selectedCell.value;
    cellSaveError = null;
  }

  async function saveInlineCell() {
    if (isSavingCell || !selectedCell || !isCellDirty) return;
    const targetCellKey = selectedCell.key;
    cellSaveError = null;
    isSavingCell = true;
    try {
      await db.updateEntity({
        kind: "box-cell",
        id: box.id,
        cellKey: targetCellKey,
        value: inlineCellDraft.trim(),
      });
      flashCellSaved(targetCellKey);
    } catch (error) {
      cellSaveError =
        error instanceof Error
          ? error.message
          : String(error ?? "Failed to save cell.");
    } finally {
      isSavingCell = false;
    }
  }

  const hasUnsavedChanges = $derived.by(() => {
    if (!isEditing) return false;
    if (draftName.trim() !== box.name.trim()) return true;
    if (draftOwner.trim() !== box.owner.trim()) return true;
    if (draftNotes.trim() !== box.notes.trim()) return true;
    if (draftOverride.trim() !== box.override.trim()) return true;
    if (newCategoryInput.trim().length > 0) return true;
    if (
      draftCategories.length !== sortedBoxCategories.length ||
      draftCategories.some((cat, idx) => cat !== sortedBoxCategories[idx])
    ) {
      return true;
    }
    for (let r = 0; r < GRID_ROWS.length; r++) {
      for (let c = 0; c < GRID_COLS.length; c++) {
        const draftVal = (draftGrid[r]?.[c] ?? "").trim();
        const origVal = (box.grid[r]?.[c] ?? "").trim();
        if (draftVal !== origVal) return true;
      }
    }
    return false;
  });

  const activeGrid = $derived(isEditing ? draftGrid : box.grid);

  const filledCount = $derived(
    activeGrid.reduce(
      (total, row) =>
        total + row.filter((cell) => cell.trim().length > 0).length,
      0
    )
  );

  const selectedCell = $derived.by(() => {
    if (!selectedCellKey) return null;
    const rowLetter = selectedCellKey[0];
    const colNumber = Number(selectedCellKey.slice(1));
    const rowIndex = GRID_ROWS.indexOf(rowLetter as (typeof GRID_ROWS)[number]);
    const colIndex = colNumber - 1;
    if (rowIndex < 0 || colIndex < 0 || colIndex >= GRID_COLS.length) {
      return null;
    }
    return {
      key: selectedCellKey,
      rowIndex,
      colIndex,
      value: activeGrid[rowIndex]?.[colIndex] ?? "",
    };
  });

  const isOverrideDirty = $derived(
    !isEditing &&
      isEditingOverride &&
      inlineOverrideDraft.trim() !== box.override.trim()
  );

  const isCellDirty = $derived(
    !isEditing &&
      selectedCell !== null &&
      inlineCellDraft.trim() !== selectedCell.value.trim()
  );

  const hasAnyUnsavedChanges = $derived(
    hasUnsavedChanges || isOverrideDirty || isCellDirty
  );

  $effect(() =>
    unsavedChanges.register(
      () => hasAnyUnsavedChanges,
      () => {
        isEditing = false;
        saveError = null;
        isEditingOverride = false;
        overrideSaveError = null;
        inlineCellDraft = selectedCell?.value ?? "";
        cellSaveError = null;
      }
    )
  );

  function cancelEditing() {
    if (isSaving) return;
    unsavedChanges.confirmDiscard(() => {
      isEditing = false;
      saveError = null;
    });
  }

  const availableCategories = $derived.by(() => {
    const combined: string[] = [];
    for (const category of [
      ...existingCategories,
      ...draftCategories,
      ...customCategories,
    ]) {
      if (!combined.includes(category)) {
        combined.push(category);
      }
    }
    return combined.sort((a, b) => a.localeCompare(b));
  });

  function toggleCategory(category: string) {
    if (draftCategories.includes(category)) {
      draftCategories = draftCategories.filter((c) => c !== category);
    } else {
      draftCategories = [...draftCategories, category].sort((a, b) =>
        a.localeCompare(b)
      );
    }
  }

  function addCustomCategory() {
    const cleaned = newCategoryInput.replace(/[\r\n]+/g, " ").trim();
    if (!cleaned) return;
    if (!availableCategories.includes(cleaned)) {
      customCategories = [...customCategories, cleaned];
    }
    if (!draftCategories.includes(cleaned)) {
      draftCategories = [...draftCategories, cleaned].sort((a, b) =>
        a.localeCompare(b)
      );
    }
    newCategoryInput = "";
  }

  function updateDraftCell(rowIndex: number, colIndex: number, value: string) {
    draftGrid[rowIndex][colIndex] = value;
  }

  async function handleSave(event: SubmitEvent) {
    event.preventDefault();
    if (isSaving) return;

    const trimmedOwner = draftOwner.trim();
    if (!trimmedOwner) {
      saveError = "Owner is required when saving a box.";
      return;
    }

    saveError = null;
    isSaving = true;
    try {
      await db.updateEntity({
        kind: "box",
        id: box.id,
        name: draftName.trim(),
        owner: trimmedOwner,
        categories: draftCategories,
        notes: draftNotes.trim(),
        override: draftOverride.trim(),
        grid: draftGrid.map((row) => row.map((cell) => cell.trim())),
      });
      isEditing = false;
    } catch (error) {
      saveError =
        error instanceof Error
          ? error.message
          : String(error ?? "Failed to save box.");
    } finally {
      isSaving = false;
    }
  }

  $effect(() => {
    // Keep the inline cell editor synced with the selected cell's saved value.
    inlineCellDraft = selectedCell?.value ?? "";
    cellSaveError = null;
  });

  $effect(() => {
    // Reset hover and exit edit modes whenever a different box is selected.
    void box.id;
    clearHover();
    clearSavedNotices();
    isEditing = false;
    saveError = null;
    isEditingOverride = false;
    overrideSaveError = null;
    cellSaveError = null;
  });
</script>

<section
  class="border-border bg-card flex flex-col gap-6 rounded-lg border p-5"
  aria-label="Box details"
>
  {#if isEditing}
    <form class="flex flex-col gap-6" onsubmit={handleSave}>
      <div
        class="border-border flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-end sm:justify-between"
      >
        <div class="flex min-w-0 flex-1 flex-col gap-1.5">
          <div class="flex items-center gap-2">
            <label
              for="edit-box-name"
              class="text-muted-foreground text-xs font-semibold tracking-wide uppercase"
            >
              Box Name
            </label>
            <span class="text-muted-foreground font-mono text-xs">
              {box.id}
            </span>
          </div>
          <input
            id="edit-box-name"
            type="text"
            placeholder={`Box ${box.number}`}
            disabled={isSaving}
            bind:value={draftName}
            class="border-input bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring w-full max-w-md rounded-md border px-3 py-1.5 text-lg font-semibold focus:ring-2 focus:outline-none disabled:opacity-50"
          />
        </div>

        <div class="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={isSaving}
            class="border-border bg-background text-foreground hover:bg-accent inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            onclick={cancelEditing}
          >
            <X />
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            class="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          >
            {#if isSaving}
              <LoaderCircle class="animate-spin" />
              Saving...
            {:else}
              <Save />
              Save Changes
            {/if}
          </button>
        </div>
      </div>

      {#if saveError}
        <div
          transition:slide={{ duration: 150, easing: cubicOut }}
          role="alert"
          class="border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-md border p-3 text-sm"
        >
          <CircleAlert class="mt-0.5 shrink-0" />
          <span>{saveError}</span>
        </div>
      {/if}

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div
          class="border-border bg-muted/30 flex flex-col gap-1.5 rounded-md border p-3"
        >
          <label
            for="edit-box-owner"
            class="text-muted-foreground text-xs font-semibold tracking-wide uppercase"
          >
            Owner <span class="text-destructive">*</span>
          </label>
          <ComboboxInput
            id="edit-box-owner"
            value={draftOwner}
            options={existingOwners}
            placeholder="Enter owner name"
            required
            disabled={isSaving}
            onChange={(next) => (draftOwner = next)}
          />
        </div>

        <div
          class="border-border bg-muted/30 flex flex-col gap-2 rounded-md border p-3"
        >
          <span
            class="text-muted-foreground text-xs font-semibold tracking-wide uppercase"
          >
            Categories
          </span>
          {#if availableCategories.length > 0}
            <div class="flex flex-wrap gap-1.5">
              {#each availableCategories as category (category)}
                <CategoryChip
                  label={category}
                  selected={draftCategories.includes(category)}
                  disabled={isSaving}
                  variant="muted"
                  onToggle={() => toggleCategory(category)}
                />
              {/each}
            </div>
          {/if}
          <div class="flex gap-1.5">
            <input
              type="text"
              aria-label="New category name"
              placeholder="Add category..."
              disabled={isSaving}
              bind:value={newCategoryInput}
              onkeydown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addCustomCategory();
                }
              }}
              class="border-input bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring min-w-0 flex-1 rounded-md border px-2.5 py-1 text-xs focus:ring-2 focus:outline-none disabled:opacity-50"
            />
            <button
              type="button"
              disabled={isSaving || !newCategoryInput.trim()}
              class="border-border bg-background text-foreground hover:bg-accent inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
              onclick={addCustomCategory}
            >
              <Plus />
              Add
            </button>
          </div>
        </div>

        <div
          class="border-border bg-muted/30 flex flex-col gap-1.5 rounded-md border p-3"
        >
          <label
            for="edit-box-notes"
            class="text-muted-foreground text-xs font-semibold tracking-wide uppercase"
          >
            Notes
          </label>
          <textarea
            id="edit-box-notes"
            rows="3"
            placeholder="Optional notes"
            disabled={isSaving}
            bind:value={draftNotes}
            class="border-input bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring min-h-20 w-full resize-y rounded-md border px-2.5 py-1.5 text-sm focus:ring-2 focus:outline-none disabled:opacity-50"
          ></textarea>
        </div>
      </div>

      <div class="flex flex-col gap-2">
        <label
          for="edit-box-override"
          class="text-foreground text-sm font-semibold"
        >
          Override (Whole-Box Content)
        </label>
        <textarea
          id="edit-box-override"
          rows="2"
          placeholder="Whole-box contents"
          disabled={isSaving}
          bind:value={draftOverride}
          class="border-input bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring min-h-16 w-full resize-y rounded-md border p-3 text-sm focus:ring-2 focus:outline-none disabled:opacity-50"
        ></textarea>
      </div>

      <div class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-foreground text-sm font-semibold">Grid</h3>
          <span class="text-muted-foreground text-xs">
            {filledCount} / 81 filled
          </span>
        </div>

        <div class="overflow-x-auto">
          <table
            class="w-full min-w-180 table-fixed border-collapse"
            onmouseleave={clearPointerHover}
          >
            <thead>
              <tr>
                <th
                  class="text-muted-foreground w-9 p-1.5 text-xs font-semibold"
                  onmouseenter={clearPointerHover}
                >
                  <span class="sr-only">Row</span>
                </th>
                {#each GRID_COLS as col, colIndex (col)}
                  <th
                    scope="col"
                    class={[
                      "rounded-t p-1.5 text-center font-mono text-xs font-semibold transition-colors",
                      hoveredCol === colIndex
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground",
                    ]}
                    onmouseenter={() => {
                      pointerRow = null;
                      pointerCol = colIndex;
                    }}
                  >
                    {col}
                  </th>
                {/each}
              </tr>
            </thead>
            <tbody>
              {#each GRID_ROWS as rowLetter, rowIndex (rowLetter)}
                <tr>
                  <th
                    scope="row"
                    class={[
                      "rounded-l p-1.5 text-center font-mono text-xs font-semibold transition-colors",
                      hoveredRow === rowIndex
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground",
                    ]}
                    onmouseenter={() => {
                      pointerRow = rowIndex;
                      pointerCol = null;
                    }}
                  >
                    {rowLetter}
                  </th>
                  {#each GRID_COLS as col, colIndex (col)}
                    {@const cellKey = `${rowLetter}${col}`}
                    {@const cellValue = draftGrid[rowIndex]?.[colIndex] ?? ""}
                    {@const hasValue = cellValue.trim().length > 0}
                    {@const isHovered =
                      hoveredRow === rowIndex && hoveredCol === colIndex}
                    {@const isCrosshair =
                      hoveredRow === rowIndex || hoveredCol === colIndex}
                    <td
                      class={[
                        "border-border border p-0 align-top transition-colors",
                        isHovered
                          ? "bg-accent/70"
                          : isCrosshair
                            ? hasValue
                              ? "bg-accent/40"
                              : "bg-muted/50"
                            : hasValue
                              ? "bg-secondary/40"
                              : "bg-background",
                      ]}
                      onmouseenter={() => {
                        pointerRow = rowIndex;
                        pointerCol = colIndex;
                      }}
                    >
                      <div class="flex h-16 flex-col p-1">
                        <span
                          class="text-muted-foreground font-mono text-[10px] leading-none"
                        >
                          {cellKey}
                        </span>
                        <textarea
                          aria-label={`Cell ${cellKey}`}
                          disabled={isSaving}
                          value={cellValue}
                          onfocus={() => {
                            focusedRow = rowIndex;
                            focusedCol = colIndex;
                          }}
                          onblur={clearFocusHover}
                          oninput={(event) =>
                            updateDraftCell(
                              rowIndex,
                              colIndex,
                              event.currentTarget.value
                            )}
                          class="text-foreground focus:ring-ring mt-0.5 size-full resize-none rounded bg-transparent px-0.5 text-xs/tight focus:ring-1 focus:outline-none disabled:opacity-50"
                        ></textarea>
                      </div>
                    </td>
                  {/each}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>
    </form>
  {:else}
    <div
      class="border-border flex flex-col gap-2 border-b pb-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div class="min-w-0">
        <h2 class="text-foreground min-w-0 text-2xl font-bold tracking-tight">
          {box.name || `Box ${box.number}`}
        </h2>
        <span class="text-muted-foreground font-mono text-xs">
          {box.id}
        </span>
      </div>

      <div
        class="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-auto"
      >
        {#if onDelete}
          <Tooltip text={canDelete ? undefined : deleteDisabledReason}>
            <button
              type="button"
              disabled={!canDelete}
              class="border-destructive/40 bg-background text-destructive enabled:hover:bg-destructive/10 inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
              onclick={handleDeleteBoxClick}
            >
              <Trash2 />
              Delete Box
            </button>
          </Tooltip>
        {/if}

        <button
          type="button"
          class="border-border bg-background text-foreground hover:bg-accent inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors"
          onclick={handleEditBoxClick}
        >
          <Pencil />
          Edit Box
        </button>
      </div>
    </div>

    <dl class="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <div class="border-border bg-muted/30 rounded-md border p-3">
        <dt
          class="text-muted-foreground text-xs font-semibold tracking-wide uppercase"
        >
          Owner
        </dt>
        <dd class="text-foreground mt-1 text-sm">
          {#if box.owner}
            {box.owner}
          {:else}
            <span class="text-muted-foreground italic">None</span>
          {/if}
        </dd>
      </div>

      <div class="border-border bg-muted/30 rounded-md border p-3">
        <dt
          class="text-muted-foreground text-xs font-semibold tracking-wide uppercase"
        >
          Categories
        </dt>
        <dd class="mt-1.5 flex flex-wrap gap-1.5">
          {#if sortedBoxCategories.length > 0}
            <!-- Target URL combines `resolve("/search")` with query params. -->
            <!-- eslint-disable svelte/no-navigation-without-resolve -->
            {#each sortedBoxCategories as category (category)}
              <a
                href={buildCategorySearchHref(category)}
                title={`Search boxes in "${category}"`}
                class="border-border/60 bg-secondary text-secondary-foreground hover:border-primary/45 hover:bg-accent hover:text-accent-foreground inline-flex cursor-pointer items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors"
              >
                {category}
              </a>
            {/each}
            <!-- eslint-enable svelte/no-navigation-without-resolve -->
          {:else}
            <span class="text-muted-foreground text-sm italic">None</span>
          {/if}
        </dd>
      </div>

      <div class="border-border bg-muted/30 rounded-md border p-3">
        <dt
          class="text-muted-foreground text-xs font-semibold tracking-wide uppercase"
        >
          Notes
        </dt>
        <dd class="text-foreground mt-1 text-sm whitespace-pre-wrap">
          {#if box.notes.trim()}
            {box.notes}
          {:else}
            <span class="text-muted-foreground italic">None</span>
          {/if}
        </dd>
      </div>
    </dl>

    <div class="flex flex-col gap-2">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <h3 class="text-foreground text-sm font-semibold">
            Override (Whole-Box Content)
          </h3>
          {#if overrideJustSaved && !isEditingOverride}
            <span
              transition:fade={{ duration: 150 }}
              role="status"
              class="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400"
            >
              <Check strokeWidth={2.5} />
              Saved
            </span>
          {/if}
        </div>
        {#if !isEditingOverride}
          <button
            type="button"
            class="text-muted-foreground hover:text-foreground inline-flex cursor-pointer items-center gap-1 text-xs font-medium transition-colors"
            onclick={startInlineOverrideEdit}
          >
            <Pencil />
            Edit
          </button>
        {/if}
      </div>

      {#if isEditingOverride}
        <div
          transition:slide={{ duration: 150, easing: cubicOut }}
          class="border-border bg-muted/40 flex flex-col gap-2 rounded-md border p-3"
        >
          <textarea
            bind:this={overrideTextareaEl}
            rows="2"
            aria-label="Override (Whole-Box Content)"
            placeholder="Whole-box contents"
            disabled={isSavingOverride}
            bind:value={inlineOverrideDraft}
            onkeydown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                event.preventDefault();
                void saveInlineOverride();
              } else if (event.key === "Escape") {
                event.preventDefault();
                cancelInlineOverrideEdit();
              }
            }}
            class="border-input bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring min-h-16 w-full resize-y rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none disabled:opacity-50"
          ></textarea>

          {#if overrideSaveError}
            <div
              transition:slide={{ duration: 150, easing: cubicOut }}
              role="alert"
              class="border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-md border p-2.5 text-xs"
            >
              <CircleAlert class="mt-0.5 shrink-0" />
              <span>{overrideSaveError}</span>
            </div>
          {/if}

          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-muted-foreground text-xs">
              Press Cmd/Ctrl+Enter to save
            </span>
            <div class="flex items-center gap-2">
              <button
                type="button"
                disabled={isSavingOverride}
                class="border-border bg-background text-foreground hover:bg-accent inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                onclick={cancelInlineOverrideEdit}
              >
                <X />
                Cancel
              </button>
              <button
                type="button"
                disabled={isSavingOverride || !isOverrideDirty}
                class="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex cursor-pointer items-center gap-1 rounded-md px-3 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                onclick={() => void saveInlineOverride()}
              >
                {#if isSavingOverride}
                  <LoaderCircle class="animate-spin" />
                  Saving...
                {:else}
                  <Save />
                  Save
                {/if}
              </button>
            </div>
          </div>
        </div>
      {:else}
        <button
          type="button"
          class={[
            "hover:border-primary/45 hover:bg-accent/40 w-full cursor-pointer rounded-md border p-3 text-left text-sm whitespace-pre-wrap transition-colors",
            box.override.trim()
              ? "border-border bg-muted/40 text-foreground"
              : "border-border text-muted-foreground border-dashed italic",
          ]}
          onclick={startInlineOverrideEdit}
        >
          {box.override.trim() ? box.override : "None"}
        </button>
      {/if}
    </div>

    <div class="flex flex-col gap-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-foreground text-sm font-semibold">Grid</h3>
        <span class="text-muted-foreground text-xs">
          {filledCount} / 81 filled
        </span>
      </div>

      {#if selectedCell}
        <div
          transition:slide={{ duration: 150, easing: cubicOut }}
          class="border-border bg-muted/50 flex flex-col gap-2 rounded-md border p-3 text-sm"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <label
                for="inline-cell-editor"
                class="text-foreground font-mono text-xs font-semibold"
              >
                Cell {selectedCell.key}
              </label>
              {#if cellJustSavedKey === selectedCell.key && !isCellDirty && !isSavingCell}
                <span
                  transition:fade={{ duration: 150 }}
                  role="status"
                  class="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400"
                >
                  <Check strokeWidth={2.5} />
                  Saved
                </span>
              {/if}
            </div>
            <button
              type="button"
              disabled={isSavingCell}
              class="text-muted-foreground hover:text-foreground cursor-pointer text-xs underline disabled:cursor-not-allowed disabled:opacity-50"
              onclick={() => selectCell(null)}
            >
              Clear selection
            </button>
          </div>

          <textarea
            id="inline-cell-editor"
            rows="2"
            placeholder="Empty"
            disabled={isSavingCell}
            bind:value={inlineCellDraft}
            onkeydown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                event.preventDefault();
                void saveInlineCell();
              } else if (event.key === "Escape" && isCellDirty) {
                event.preventDefault();
                cancelInlineCellEdit();
              }
            }}
            class="border-input bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring min-h-14 w-full resize-y rounded-md border px-2.5 py-1.5 text-sm focus:ring-2 focus:outline-none disabled:opacity-50"
          ></textarea>

          {#if cellSaveError}
            <div
              transition:slide={{ duration: 150, easing: cubicOut }}
              role="alert"
              class="border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-md border p-2.5 text-xs"
            >
              <CircleAlert class="mt-0.5 shrink-0" />
              <span>{cellSaveError}</span>
            </div>
          {/if}

          {#if isCellDirty || isSavingCell}
            <div
              transition:slide={{ duration: 140, easing: cubicOut }}
              class="flex flex-wrap items-center justify-between gap-2"
            >
              <span class="text-muted-foreground text-xs">
                Press Cmd/Ctrl+Enter to save
              </span>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSavingCell}
                  class="border-border bg-background text-foreground hover:bg-accent inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                  onclick={cancelInlineCellEdit}
                >
                  <X />
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSavingCell || !isCellDirty}
                  class="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex cursor-pointer items-center gap-1 rounded-md px-3 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                  onclick={() => void saveInlineCell()}
                >
                  {#if isSavingCell}
                    <LoaderCircle class="animate-spin" />
                    Saving...
                  {:else}
                    <Save />
                    Save
                  {/if}
                </button>
              </div>
            </div>
          {/if}
        </div>
      {/if}

      <div class="overflow-x-auto">
        <table
          class="w-full min-w-180 table-fixed border-collapse"
          onmouseleave={clearPointerHover}
        >
          <thead>
            <tr>
              <th
                class="text-muted-foreground w-9 p-1.5 text-xs font-semibold"
                onmouseenter={clearPointerHover}
              >
                <span class="sr-only">Row</span>
              </th>
              {#each GRID_COLS as col, colIndex (col)}
                <th
                  scope="col"
                  class={[
                    "rounded-t p-1.5 text-center font-mono text-xs font-semibold transition-colors",
                    hoveredCol === colIndex
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground",
                  ]}
                  onmouseenter={() => {
                    pointerRow = null;
                    pointerCol = colIndex;
                  }}
                >
                  {col}
                </th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#each GRID_ROWS as rowLetter, rowIndex (rowLetter)}
              <tr>
                <th
                  scope="row"
                  class={[
                    "rounded-l p-1.5 text-center font-mono text-xs font-semibold transition-colors",
                    hoveredRow === rowIndex
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground",
                  ]}
                  onmouseenter={() => {
                    pointerRow = rowIndex;
                    pointerCol = null;
                  }}
                >
                  {rowLetter}
                </th>
                {#each GRID_COLS as col, colIndex (col)}
                  {@const cellKey = `${rowLetter}${col}`}
                  {@const cellValue = box.grid[rowIndex]?.[colIndex] ?? ""}
                  {@const hasValue = cellValue.trim().length > 0}
                  {@const isSelected = selectedCellKey === cellKey}
                  {@const isHovered =
                    hoveredRow === rowIndex && hoveredCol === colIndex}
                  {@const isCrosshair =
                    hoveredRow === rowIndex || hoveredCol === colIndex}
                  <td class="border-border border p-0 align-top">
                    <button
                      type="button"
                      title={hasValue
                        ? `${cellKey}: ${cellValue}`
                        : `${cellKey}: Empty`}
                      aria-pressed={isSelected}
                      class={[
                        "flex h-16 w-full cursor-pointer flex-col justify-between p-1.5 text-left text-xs transition-colors",
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : isHovered
                            ? "bg-accent text-accent-foreground ring-primary/45 ring-1 ring-inset"
                            : isCrosshair
                              ? hasValue
                                ? "bg-accent/70 text-foreground"
                                : "bg-muted/60 text-muted-foreground"
                              : hasValue
                                ? "bg-secondary/60 text-foreground"
                                : "bg-background text-muted-foreground/60",
                      ]}
                      onmouseenter={() => {
                        pointerRow = rowIndex;
                        pointerCol = colIndex;
                      }}
                      onfocus={() => {
                        focusedRow = rowIndex;
                        focusedCol = colIndex;
                      }}
                      onblur={clearFocusHover}
                      onclick={() => selectCell(isSelected ? null : cellKey)}
                    >
                      <span
                        class={[
                          "font-mono text-[10px]",
                          isSelected
                            ? "text-primary-foreground/75"
                            : "text-muted-foreground",
                        ]}
                      >
                        {cellKey}
                      </span>
                      {#if hasValue}
                        <span
                          class="line-clamp-2 leading-tight font-medium wrap-break-word whitespace-pre-wrap"
                        >
                          {cellValue}
                        </span>
                      {/if}
                    </button>
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  {/if}
</section>
