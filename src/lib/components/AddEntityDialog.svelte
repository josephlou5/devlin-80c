<script lang="ts">
  import {
    ChevronRight,
    CircleAlert,
    LoaderCircle,
    Plus,
    X,
  } from "@lucide/svelte";
  import { untrack } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, scale, slide } from "svelte/transition";

  import CategoryChip from "$components/CategoryChip.svelte";
  import ComboboxInput from "$components/ComboboxInput.svelte";
  import { db } from "$lib/database.svelte";
  import {
    type CreateEntityDescendants,
    type CreateEntityRequest,
    type EntityKind,
    formatEntityNumberPreview,
    getNextEntityNumbers,
    MAX_CREATED_ENTITIES,
    normalizeCreateDescendants,
    type NormalizedCreateDescendants,
  } from "$lib/types";
  import { unsavedChanges } from "$lib/unsavedChanges.svelte";

  interface Props {
    kind: EntityKind;
    parentId?: string;
    parentPath: string[];
    nextNumber: number;
    existingNumbers: number[];
    existingOwners?: string[];
    existingCategories?: string[];
    onClose: () => void;
    onCreated: (createdIds: string[]) => void;
  }

  const ENTITY_LABELS: Record<
    EntityKind,
    { singular: string; plural: string; pluralTitle: string }
  > = {
    freezer: {
      singular: "Freezer",
      plural: "freezers",
      pluralTitle: "Freezers",
    },
    shelf: { singular: "Shelf", plural: "shelves", pluralTitle: "Shelves" },
    rack: { singular: "Rack", plural: "racks", pluralTitle: "Racks" },
    drawer: { singular: "Drawer", plural: "drawers", pluralTitle: "Drawers" },
    box: { singular: "Box", plural: "boxes", pluralTitle: "Boxes" },
  };

  const {
    kind,
    parentId,
    parentPath,
    nextNumber,
    existingNumbers,
    existingOwners = [],
    existingCategories = [],
    onClose,
    onCreated,
  }: Props = $props();

  const initialNumber = untrack(() => nextNumber);
  let numberInput = $state(String(initialNumber));
  let numberInputEl = $state<HTMLInputElement | null>(null);
  let countInput = $state("1");
  let name = $state("");
  let shelvesInput = $state("");
  let racksInput = $state("");
  let drawersInput = $state("");
  let boxesInput = $state("");
  let owner = $state("");
  let selectedCategories = $state<string[]>([]);
  let customCategories = $state<string[]>([]);
  let newCategoryInput = $state("");
  let notes = $state("");
  let override = $state("");
  let isSubmitting = $state(false);
  let isSaved = $state(false);
  let errorMessage = $state<string | null>(null);

  const label = $derived(ENTITY_LABELS[kind]);
  const supportsMultiple = $derived(kind !== "freezer");

  const parsedCount = $derived.by<number | null>(() => {
    if (!supportsMultiple) return 1;
    const trimmed = countInput.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
  });

  const countError = $derived.by<string | null>(() => {
    if (!supportsMultiple) return null;
    const trimmed = countInput.trim();
    if (!trimmed) {
      return "Count is required.";
    }
    if (parsedCount === null) {
      return "Count must be a positive integer.";
    }
    if (parsedCount > MAX_CREATED_ENTITIES) {
      const limit = MAX_CREATED_ENTITIES.toLocaleString();
      return (
        `Cannot create ${parsedCount.toLocaleString()} items at once ` +
        `(limit is ${limit}).`
      );
    }
    return null;
  });

  const isMultiple = $derived(
    supportsMultiple && parsedCount !== null && parsedCount > 1
  );

  const parsedNumber = $derived.by<number | null>(() => {
    const trimmed = numberInput.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
  });

  const numberError = $derived.by<string | null>(() => {
    const trimmed = numberInput.trim();
    const fieldName = isMultiple
      ? "Starting number"
      : `${label.singular} number`;
    if (!trimmed) {
      return `${fieldName} is required.`;
    }
    if (parsedNumber === null) {
      return `${fieldName} must be a positive integer.`;
    }
    if (!isMultiple && existingNumbers.includes(parsedNumber)) {
      return `${label.singular} ${parsedNumber} already exists.`;
    }
    return null;
  });

  const targetNumbers = $derived.by<number[]>(() => {
    if (parsedNumber === null || parsedCount === null || countError) {
      return [];
    }
    if (!isMultiple) {
      return numberError ? [] : [parsedNumber];
    }
    return getNextEntityNumbers(existingNumbers, parsedNumber, parsedCount);
  });

  const numbersPreview = $derived.by<string | null>(() => {
    if (!isMultiple || targetNumbers.length === 0) return null;
    const formatted = formatEntityNumberPreview(targetNumbers);
    return `Will create ${label.pluralTitle} ${formatted}.`;
  });

  type DescendantKey = "shelves" | "racks" | "drawers" | "boxes";

  interface DescendantField {
    key: DescendantKey;
    label: string;
    enabled: boolean;
    value: string;
    parsed: number | null;
    error: string | null;
  }

  function parseDescendantInput(raw: string): number | null {
    const trimmed = raw.trim();
    if (trimmed === "") return 0;
    if (!/^\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
  }

  function setDescendantInput(key: DescendantKey, value: string) {
    switch (key) {
      case "shelves":
        shelvesInput = value;
        break;
      case "racks":
        racksInput = value;
        break;
      case "drawers":
        drawersInput = value;
        break;
      case "boxes":
        boxesInput = value;
        break;
    }
    errorMessage = null;
  }

  const descendantFields = $derived.by<DescendantField[]>(() => {
    if (kind === "box") return [];

    const fields: DescendantField[] = [];
    const parsedShelves = parseDescendantInput(shelvesInput);
    const parsedRacks = parseDescendantInput(racksInput);
    const parsedDrawers = parseDescendantInput(drawersInput);
    const parsedBoxes = parseDescendantInput(boxesInput);

    const pushField = (
      key: DescendantKey,
      fieldLabel: string,
      enabled: boolean,
      value: string,
      parsed: number | null
    ) => {
      fields.push({
        key,
        label: fieldLabel,
        enabled,
        value,
        parsed,
        error:
          enabled && parsed === null
            ? `${fieldLabel} must be a non-negative integer.`
            : null,
      });
    };

    let parentPositive = true;
    if (kind === "freezer") {
      pushField("shelves", "Shelves", true, shelvesInput, parsedShelves);
      parentPositive = (parsedShelves ?? 0) > 0;
    }
    if (kind === "freezer" || kind === "shelf") {
      const enabled = kind === "shelf" || parentPositive;
      pushField(
        "racks",
        kind === "shelf" && !isMultiple ? "Racks" : "Racks per shelf",
        enabled,
        racksInput,
        parsedRacks
      );
      parentPositive = enabled && (parsedRacks ?? 0) > 0;
    }
    if (kind === "freezer" || kind === "shelf" || kind === "rack") {
      const enabled = kind === "rack" || parentPositive;
      pushField(
        "drawers",
        kind === "rack" && !isMultiple ? "Drawers" : "Drawers per rack",
        enabled,
        drawersInput,
        parsedDrawers
      );
      parentPositive = enabled && (parsedDrawers ?? 0) > 0;
    }
    const boxesEnabled = kind === "drawer" || parentPositive;
    pushField(
      "boxes",
      kind === "drawer" && !isMultiple ? "Boxes" : "Boxes per drawer",
      boxesEnabled,
      boxesInput,
      parsedBoxes
    );

    return fields;
  });

  const descendantsValidation = $derived.by<{
    normalized: NormalizedCreateDescendants | null;
    error: string | null;
    isLimitError: boolean;
  }>(() => {
    if (kind === "box" || countError) {
      return { normalized: null, error: null, isLimitError: false };
    }

    const fieldError = descendantFields.find((field) => field.error)?.error;
    if (fieldError) {
      return { normalized: null, error: fieldError, isLimitError: false };
    }

    const counts: CreateEntityDescendants = {};
    for (const field of descendantFields) {
      if (field.enabled && field.parsed !== null) {
        counts[field.key] = field.parsed;
      }
    }

    try {
      return {
        normalized: normalizeCreateDescendants(kind, counts, parsedCount ?? 1),
        error: null,
        isLimitError: false,
      };
    } catch (error) {
      return {
        normalized: null,
        error:
          error instanceof Error
            ? error.message
            : String(error ?? "Invalid descendant counts."),
        isLimitError: true,
      };
    }
  });

  function formatCount(
    count: number,
    singular: string,
    plural: string
  ): string {
    return `${count.toLocaleString()} ${count === 1 ? singular : plural}`;
  }

  function formatList(items: string[]): string {
    if (items.length <= 1) return items[0] ?? "";
    if (items.length === 2) return `${items[0]} and ${items[1]}`;
    return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
  }

  const descendantsSummary = $derived.by<string | null>(() => {
    const normalized = descendantsValidation.normalized;
    if (!normalized || normalized.totalDescendants === 0) return null;

    const parts: string[] = [];
    if (normalized.totalShelves > 0) {
      parts.push(formatCount(normalized.totalShelves, "shelf", "shelves"));
    }
    if (normalized.totalRacks > 0) {
      parts.push(formatCount(normalized.totalRacks, "rack", "racks"));
    }
    if (normalized.totalDrawers > 0) {
      parts.push(formatCount(normalized.totalDrawers, "drawer", "drawers"));
    }
    if (normalized.totalBoxes > 0) {
      parts.push(formatCount(normalized.totalBoxes, "box", "boxes"));
    }

    if (isMultiple && parsedCount !== null) {
      const rootPart = formatCount(
        parsedCount,
        label.singular.toLowerCase(),
        label.plural
      );
      const allParts = formatList([rootPart, ...parts]);
      const total = normalized.totalItems.toLocaleString();
      return `Creates ${allParts} (${total} items total).`;
    }

    const list = formatList(parts);
    if (parts.length > 1) {
      const total = normalized.totalDescendants.toLocaleString();
      return `Also creates ${list} (${total} items total).`;
    }
    return `Also creates ${list}.`;
  });

  const availableCategories = $derived.by(() => {
    const combined: string[] = [];
    for (const category of [...existingCategories, ...customCategories]) {
      if (!combined.includes(category)) {
        combined.push(category);
      }
    }
    return combined.sort((a, b) => a.localeCompare(b));
  });

  function toggleCategory(category: string) {
    if (selectedCategories.includes(category)) {
      selectedCategories = selectedCategories.filter((c) => c !== category);
    } else {
      selectedCategories = [...selectedCategories, category].sort((a, b) =>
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
    if (!selectedCategories.includes(cleaned)) {
      selectedCategories = [...selectedCategories, cleaned].sort((a, b) =>
        a.localeCompare(b)
      );
    }
    newCategoryInput = "";
  }

  function buildRequest(): CreateEntityRequest {
    if (countError) {
      throw new Error(countError);
    }
    if (numberError || parsedNumber === null || targetNumbers.length === 0) {
      throw new Error(numberError ?? "Invalid entity number.");
    }
    if (descendantsValidation.error) {
      throw new Error(descendantsValidation.error);
    }

    const normalized = descendantsValidation.normalized;
    const descendants: CreateEntityDescendants | undefined =
      normalized && normalized.totalDescendants > 0
        ? {
            shelves: normalized.shelves || undefined,
            racks: normalized.racksPerShelf || undefined,
            drawers: normalized.drawersPerRack || undefined,
            boxes: normalized.boxesPerDrawer || undefined,
          }
        : undefined;

    switch (kind) {
      case "freezer":
        return {
          kind: "freezer",
          number: parsedNumber,
          name: name.trim() || undefined,
          descendants,
        };
      case "shelf":
        if (!parentId) throw new Error("Missing parent freezer ID.");
        return {
          kind: "shelf",
          freezerId: parentId,
          numbers: targetNumbers,
          descendants,
        };
      case "rack":
        if (!parentId) throw new Error("Missing parent shelf ID.");
        return {
          kind: "rack",
          shelfId: parentId,
          numbers: targetNumbers,
          descendants,
        };
      case "drawer":
        if (!parentId) throw new Error("Missing parent rack ID.");
        return {
          kind: "drawer",
          rackId: parentId,
          numbers: targetNumbers,
          descendants,
        };
      case "box": {
        if (!parentId) throw new Error("Missing parent drawer ID.");
        return {
          kind: "box",
          drawerId: parentId,
          numbers: targetNumbers,
          name: name.trim() || undefined,
          owner: owner.trim() || undefined,
          categories: selectedCategories,
          notes: notes.trim() || undefined,
          override: override.trim() || undefined,
        };
      }
    }
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (isSubmitting) return;

    errorMessage = null;
    let request: CreateEntityRequest;
    try {
      request = buildRequest();
    } catch (error) {
      errorMessage =
        error instanceof Error
          ? error.message
          : String(error ?? "Invalid form input.");
      return;
    }

    isSubmitting = true;
    try {
      const response = await db.createEntity(request);
      if (!response.ok) {
        errorMessage = response.error;
        numberInputEl?.focus();
        numberInputEl?.select();
        return;
      }
      isSaved = true;
      onCreated(response.createdIds);
    } catch (error) {
      errorMessage =
        error instanceof Error
          ? error.message
          : String(error ?? "Failed to create entity.");
    } finally {
      isSubmitting = false;
    }
  }

  const hasActiveDescendantInput = $derived(
    descendantFields.some(
      (field) => field.enabled && (field.parsed === null || field.parsed > 0)
    )
  );

  const hasUnsavedChanges = $derived(
    !isSaved &&
      (numberInput.trim() !== String(initialNumber) ||
        (supportsMultiple && countInput.trim() !== "1") ||
        name.trim().length > 0 ||
        hasActiveDescendantInput ||
        owner.trim().length > 0 ||
        selectedCategories.length > 0 ||
        newCategoryInput.trim().length > 0 ||
        notes.trim().length > 0 ||
        override.trim().length > 0)
  );

  $effect(() =>
    unsavedChanges.register(
      () => hasUnsavedChanges,
      () => onClose()
    )
  );

  function requestClose() {
    if (isSubmitting) return;
    unsavedChanges.confirmDiscard(onClose);
  }

  function handleWindowKeydown(event: KeyboardEvent) {
    if (
      event.key === "Escape" &&
      !isSubmitting &&
      !unsavedChanges.pendingPrompt
    ) {
      requestClose();
    }
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<div
  transition:fade={{ duration: 150 }}
  class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
  role="presentation"
  onclick={(event) => {
    if (event.target === event.currentTarget) {
      requestClose();
    }
  }}
>
  <div
    transition:scale={{
      duration: 160,
      start: 0.96,
      opacity: 0,
      easing: cubicOut,
    }}
    role="dialog"
    aria-modal="true"
    aria-labelledby="add-entity-dialog-title"
    class="border-border bg-card text-card-foreground max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border shadow-xl"
  >
    <div
      class="border-border flex items-center justify-between gap-3 border-b px-5 py-4"
    >
      <div>
        <h2
          id="add-entity-dialog-title"
          class="text-foreground text-lg font-semibold tracking-tight"
        >
          Add {isMultiple ? label.pluralTitle : label.singular}
        </h2>
        {#if parentPath.length > 0}
          <p
            class="text-muted-foreground mt-1 flex flex-wrap items-center gap-1 text-xs"
          >
            {#each parentPath as segment, index (index)}
              {#if index > 0}
                <ChevronRight class="shrink-0" />
              {/if}
              <span>{segment}</span>
            {/each}
          </p>
        {/if}
      </div>

      <button
        type="button"
        aria-label="Close dialog"
        disabled={isSubmitting}
        class="text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer rounded-md p-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        onclick={requestClose}
      >
        <X />
      </button>
    </div>

    <form class="flex flex-col gap-4 p-5" onsubmit={handleSubmit}>
      {#if errorMessage}
        <div
          transition:slide={{ duration: 150, easing: cubicOut }}
          role="alert"
          class="border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-md border p-3 text-sm"
        >
          <CircleAlert class="mt-0.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      {/if}

      <div class="flex flex-col gap-1.5">
        <div
          class={[
            "grid gap-3",
            supportsMultiple ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1",
          ]}
        >
          <div class="flex flex-col gap-1.5">
            <label
              for="add-entity-number"
              class="text-muted-foreground text-xs font-medium tracking-wide uppercase"
            >
              {isMultiple ? "Starting Number" : `${label.singular} Number`}
              <span class="text-destructive">*</span>
            </label>
            <div class="flex items-center gap-2">
              <input
                bind:this={numberInputEl}
                id="add-entity-number"
                type="number"
                min="1"
                step="1"
                inputmode="numeric"
                required
                disabled={isSubmitting}
                aria-invalid={Boolean(numberError)}
                aria-describedby={numberError
                  ? "add-entity-number-error"
                  : undefined}
                value={numberInput}
                oninput={(event) => {
                  numberInput = event.currentTarget.value;
                  errorMessage = null;
                }}
                class={[
                  "bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring min-w-0 flex-1 rounded-md border px-3 py-2 text-sm font-medium focus:ring-2 focus:outline-none disabled:opacity-50",
                  numberError ? "border-destructive" : "border-input",
                ]}
              />
              {#if !isMultiple && numberError && !existingNumbers.includes(nextNumber)}
                <button
                  type="button"
                  disabled={isSubmitting}
                  class="border-border bg-background text-foreground hover:bg-accent shrink-0 cursor-pointer rounded-md border px-3 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                  onclick={() => {
                    numberInput = String(nextNumber);
                    errorMessage = null;
                  }}
                >
                  Use {nextNumber}
                </button>
              {/if}
            </div>
            {#if numberError}
              <p id="add-entity-number-error" class="text-destructive text-xs">
                {numberError}
              </p>
            {/if}
          </div>

          {#if supportsMultiple}
            <div class="flex flex-col gap-1.5">
              <label
                for="add-entity-count"
                class="text-muted-foreground text-xs font-medium tracking-wide uppercase"
              >
                Count <span class="text-destructive">*</span>
              </label>
              <input
                id="add-entity-count"
                type="number"
                min="1"
                step="1"
                inputmode="numeric"
                required
                disabled={isSubmitting}
                aria-invalid={Boolean(countError)}
                aria-describedby={countError
                  ? "add-entity-count-error"
                  : undefined}
                value={countInput}
                oninput={(event) => {
                  countInput = event.currentTarget.value;
                  errorMessage = null;
                }}
                class={[
                  "bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring w-full rounded-md border px-3 py-2 text-sm font-medium focus:ring-2 focus:outline-none disabled:opacity-50",
                  countError ? "border-destructive" : "border-input",
                ]}
              />
              {#if countError}
                <p id="add-entity-count-error" class="text-destructive text-xs">
                  {countError}
                </p>
              {/if}
            </div>
          {/if}
        </div>

        {#if numbersPreview}
          <p class="text-muted-foreground text-xs">{numbersPreview}</p>
        {/if}
      </div>

      {#if kind === "box" && isMultiple && parsedCount !== null}
        <p class="text-muted-foreground text-xs">
          Details below apply to all {parsedCount.toLocaleString()} boxes.
        </p>
      {/if}

      {#if kind === "freezer" || kind === "box"}
        <div class="flex flex-col gap-1.5">
          <label
            for="add-entity-name"
            class="text-muted-foreground text-xs font-medium tracking-wide uppercase"
          >
            {label.singular} Name
          </label>
          <input
            id="add-entity-name"
            type="text"
            placeholder="Display name"
            disabled={isSubmitting}
            bind:value={name}
            class="border-input bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring w-full rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none disabled:opacity-50"
          />
        </div>
      {/if}

      {#if descendantFields.length > 0}
        <div
          role="group"
          aria-labelledby="add-entity-descendants-heading"
          class="border-border bg-muted/30 flex flex-col gap-3 rounded-md border p-3.5"
        >
          <div class="flex flex-col gap-0.5">
            <h3
              id="add-entity-descendants-heading"
              class="text-muted-foreground text-xs font-medium tracking-wide uppercase"
            >
              Auto-Create Contents
            </h3>
            <p class="text-muted-foreground text-xs">
              Leave blank or 0 to add {isMultiple
                ? `these ${label.plural}`
                : `this ${label.singular.toLowerCase()}`} empty.
            </p>
          </div>

          <div
            class={[
              "grid gap-3",
              descendantFields.length > 1
                ? "grid-cols-1 sm:grid-cols-2"
                : "grid-cols-1",
            ]}
          >
            {#each descendantFields as field (field.key)}
              {@const inputId = `add-entity-descendants-${field.key}`}
              <div class="flex flex-col gap-1">
                <label
                  for={inputId}
                  class={[
                    "text-xs font-medium",
                    field.enabled
                      ? "text-foreground"
                      : "text-muted-foreground/70",
                  ]}
                >
                  {field.label}
                </label>
                <input
                  id={inputId}
                  type="number"
                  min="0"
                  step="1"
                  inputmode="numeric"
                  placeholder="0"
                  disabled={isSubmitting || !field.enabled}
                  aria-invalid={Boolean(field.error)}
                  aria-describedby={field.error
                    ? `${inputId}-error`
                    : undefined}
                  value={field.enabled ? field.value : ""}
                  oninput={(event) => {
                    setDescendantInput(field.key, event.currentTarget.value);
                  }}
                  class={[
                    "bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring w-full rounded-md border px-3 py-1.5 text-sm focus:ring-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50",
                    field.error ? "border-destructive" : "border-input",
                  ]}
                />
                {#if field.error}
                  <p id={`${inputId}-error`} class="text-destructive text-xs">
                    {field.error}
                  </p>
                {/if}
              </div>
            {/each}
          </div>

          {#if descendantsValidation.isLimitError && descendantsValidation.error}
            <p class="text-destructive text-xs">
              {descendantsValidation.error}
            </p>
          {:else if descendantsSummary}
            <p class="text-muted-foreground text-xs">{descendantsSummary}</p>
          {/if}
        </div>
      {/if}

      {#if kind === "box"}
        <div class="flex flex-col gap-1.5">
          <label
            for="add-entity-owner"
            class="text-muted-foreground text-xs font-medium tracking-wide uppercase"
          >
            Owner
          </label>
          <ComboboxInput
            id="add-entity-owner"
            value={owner}
            options={existingOwners}
            placeholder="Owner name"
            disabled={isSubmitting}
            onChange={(next) => (owner = next)}
          />
        </div>

        <div class="flex flex-col gap-2">
          <span
            class="text-muted-foreground text-xs font-medium tracking-wide uppercase"
          >
            Categories
          </span>
          {#if availableCategories.length > 0}
            <div class="flex flex-wrap gap-1.5">
              {#each availableCategories as category (category)}
                <CategoryChip
                  label={category}
                  selected={selectedCategories.includes(category)}
                  disabled={isSubmitting}
                  onToggle={() => toggleCategory(category)}
                />
              {/each}
            </div>
          {/if}

          <div class="flex gap-2">
            <input
              type="text"
              aria-label="New category name"
              placeholder="Add new category..."
              disabled={isSubmitting}
              bind:value={newCategoryInput}
              onkeydown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addCustomCategory();
                }
              }}
              class="border-input bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring flex-1 rounded-md border px-3 py-1.5 text-sm focus:ring-2 focus:outline-none disabled:opacity-50"
            />
            <button
              type="button"
              disabled={isSubmitting || !newCategoryInput.trim()}
              class="border-border bg-background text-foreground hover:bg-accent inline-flex cursor-pointer items-center gap-1 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
              onclick={addCustomCategory}
            >
              <Plus />
              Add
            </button>
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <label
            for="add-entity-notes"
            class="text-muted-foreground text-xs font-medium tracking-wide uppercase"
          >
            Notes
          </label>
          <textarea
            id="add-entity-notes"
            rows="2"
            placeholder="Notes"
            disabled={isSubmitting}
            bind:value={notes}
            class="border-input bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring min-h-16 w-full resize-y rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none disabled:opacity-50"
          ></textarea>
        </div>

        <div class="flex flex-col gap-1.5">
          <label
            for="add-entity-override"
            class="text-muted-foreground text-xs font-medium tracking-wide uppercase"
          >
            Override (Whole-Box Content)
          </label>
          <textarea
            id="add-entity-override"
            rows="2"
            placeholder="Whole-box contents"
            disabled={isSubmitting}
            bind:value={override}
            class="border-input bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring min-h-16 w-full resize-y rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none disabled:opacity-50"
          ></textarea>
        </div>
      {/if}

      <div class="border-border mt-1 flex justify-end gap-2 border-t pt-4">
        <button
          type="button"
          disabled={isSubmitting}
          class="border-border bg-background text-foreground hover:bg-accent cursor-pointer rounded-md border px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          onclick={requestClose}
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting ||
            Boolean(numberError) ||
            Boolean(countError) ||
            Boolean(descendantsValidation.error)}
          class="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          {#if isSubmitting}
            <LoaderCircle class="animate-spin" />
            Adding...
          {:else}
            <Plus />
            {#if isMultiple && parsedCount !== null}
              Add {parsedCount.toLocaleString()} {label.pluralTitle}
            {:else}
              Add {label.singular}
            {/if}
          {/if}
        </button>
      </div>
    </form>
  </div>
</div>
