<script lang="ts">
  import {
    ChevronRight,
    CircleAlert,
    LoaderCircle,
    Plus,
    X,
  } from "@lucide/svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, scale, slide } from "svelte/transition";

  import ComboboxInput from "$components/ComboboxInput.svelte";
  import { db } from "$lib/database.svelte";
  import type { CreateEntityRequest, EntityKind } from "$lib/types";
  import { unsavedChanges } from "$lib/unsavedChanges.svelte";

  interface Props {
    kind: EntityKind;
    parentId?: string;
    parentPath: string[];
    nextNumber: number;
    existingOwners?: string[];
    existingCategories?: string[];
    onClose: () => void;
    onCreated: (createdId: string) => void;
  }

  const ENTITY_LABELS: Record<
    EntityKind,
    { singular: string; plural: string }
  > = {
    freezer: { singular: "Freezer", plural: "freezers" },
    shelf: { singular: "Shelf", plural: "shelves" },
    rack: { singular: "Rack", plural: "racks" },
    drawer: { singular: "Drawer", plural: "drawers" },
    box: { singular: "Box", plural: "boxes" },
  };

  const {
    kind,
    parentId,
    parentPath,
    nextNumber,
    existingOwners = [],
    existingCategories = [],
    onClose,
    onCreated,
  }: Props = $props();

  let name = $state("");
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

  const availableCategories = $derived.by(() => {
    const combined: string[] = [];
    for (const category of [...existingCategories, ...customCategories]) {
      if (!combined.includes(category)) {
        combined.push(category);
      }
    }
    return combined;
  });

  function toggleCategory(category: string) {
    if (selectedCategories.includes(category)) {
      selectedCategories = selectedCategories.filter((c) => c !== category);
    } else {
      selectedCategories = [...selectedCategories, category];
    }
  }

  function addCustomCategory() {
    const cleaned = newCategoryInput.replace(/[\r\n]+/g, " ").trim();
    if (!cleaned) return;
    if (!availableCategories.includes(cleaned)) {
      customCategories = [...customCategories, cleaned];
    }
    if (!selectedCategories.includes(cleaned)) {
      selectedCategories = [...selectedCategories, cleaned];
    }
    newCategoryInput = "";
  }

  function buildRequest(): CreateEntityRequest {
    switch (kind) {
      case "freezer":
        return { kind: "freezer", name: name.trim() || undefined };
      case "shelf":
        if (!parentId) throw new Error("Missing parent freezer ID.");
        return { kind: "shelf", freezerId: parentId };
      case "rack":
        if (!parentId) throw new Error("Missing parent shelf ID.");
        return { kind: "rack", shelfId: parentId };
      case "drawer":
        if (!parentId) throw new Error("Missing parent rack ID.");
        return { kind: "drawer", rackId: parentId };
      case "box": {
        if (!parentId) throw new Error("Missing parent drawer ID.");
        const trimmedOwner = owner.trim();
        if (!trimmedOwner) {
          throw new Error("Owner is required when creating a box.");
        }
        return {
          kind: "box",
          drawerId: parentId,
          name: name.trim() || undefined,
          owner: trimmedOwner,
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
      isSaved = true;
      onCreated(response.createdId);
    } catch (error) {
      errorMessage =
        error instanceof Error
          ? error.message
          : String(error ?? "Failed to create entity.");
    } finally {
      isSubmitting = false;
    }
  }

  const hasUnsavedChanges = $derived(
    !isSaved &&
      (name.trim().length > 0 ||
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
          Add {label.singular}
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
        <label
          for="add-entity-number"
          class="text-muted-foreground text-xs font-medium tracking-wide uppercase"
        >
          {label.singular} Number
        </label>
        <input
          id="add-entity-number"
          type="text"
          value={String(nextNumber)}
          disabled
          readonly
          class="border-input bg-muted text-muted-foreground w-full cursor-not-allowed rounded-md border px-3 py-2 text-sm font-medium"
        />
        <p class="text-muted-foreground text-xs">
          Auto-populated as {label.singular} {nextNumber} based on existing
          {label.plural}.
        </p>
      </div>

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
            placeholder="Optional display name"
            disabled={isSubmitting}
            bind:value={name}
            class="border-input bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring w-full rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none disabled:opacity-50"
          />
        </div>
      {/if}

      {#if kind === "box"}
        <div class="flex flex-col gap-1.5">
          <label
            for="add-entity-owner"
            class="text-muted-foreground text-xs font-medium tracking-wide uppercase"
          >
            Owner <span class="text-destructive">*</span>
          </label>
          <ComboboxInput
            id="add-entity-owner"
            value={owner}
            options={existingOwners}
            placeholder="Enter owner name"
            required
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
                {@const isSelected = selectedCategories.includes(category)}
                <button
                  type="button"
                  aria-pressed={isSelected}
                  disabled={isSubmitting}
                  class={[
                    "cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                    isSelected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-secondary/50 text-secondary-foreground hover:bg-accent",
                  ]}
                  onclick={() => toggleCategory(category)}
                >
                  {category}
                </button>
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
            placeholder="Optional notes"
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
            placeholder="Optional whole-box description"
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
          disabled={isSubmitting}
          class="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          {#if isSubmitting}
            <LoaderCircle class="animate-spin" />
            Adding...
          {:else}
            <Plus />
            Add {label.singular}
          {/if}
        </button>
      </div>
    </form>
  </div>
</div>
