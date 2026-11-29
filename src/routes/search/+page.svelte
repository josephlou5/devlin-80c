<script lang="ts">
  import { ChevronRight, Search, ToggleRight, User, X } from "@lucide/svelte";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import FilterDropdown, {
    type FilterOption,
  } from "$components/FilterDropdown.svelte";
  import { db } from "$lib/database.svelte";
  import { browseState } from "$lib/navigation.svelte";
  import {
    buildIndexedBoxes,
    getAvailableOwners,
    searchBoxes,
    summarizeBoxContent,
    UNASSIGNED_OWNER,
  } from "$lib/search";

  const MAX_MATCHED_CELLS_SHOWN = 6;

  let query = $state("");
  let selectedFreezerId = $state("");
  let selectedOwners = $state<string[]>([]);
  let selectedCategories = $state<string[]>([]);

  const database = $derived(db.data);

  const indexedBoxes = $derived(database ? buildIndexedBoxes(database) : []);

  const freezerFilterOptions = $derived<FilterOption[]>(
    (database?.freezers ?? []).map((freezer) => ({
      value: freezer.id,
      label: freezer.name || `Freezer ${freezer.number}`,
    }))
  );

  const ownerFilterOptions = $derived.by<FilterOption[]>(() => {
    if (!database) return [];
    const { owners, hasUnassigned } = getAvailableOwners(database);
    const items: FilterOption[] = owners.map((owner) => ({
      value: owner,
      label: owner,
    }));
    if (hasUnassigned) {
      items.push({ value: UNASSIGNED_OWNER, label: "Unassigned" });
    }
    return items;
  });

  const hasActiveFilters = $derived(
    query.trim().length > 0 ||
      selectedFreezerId !== "" ||
      selectedOwners.length > 0 ||
      selectedCategories.length > 0
  );

  const results = $derived(
    hasActiveFilters
      ? searchBoxes(indexedBoxes, {
          query,
          freezerId: selectedFreezerId,
          owners: selectedOwners,
          categories: selectedCategories,
        })
      : []
  );

  function toggleCategory(category: string) {
    if (selectedCategories.includes(category)) {
      selectedCategories = selectedCategories.filter((c) => c !== category);
    } else {
      selectedCategories = [...selectedCategories, category];
    }
  }

  function toggleAllCategories() {
    if (!database) return;
    if (selectedCategories.length === database.categories.length) {
      selectedCategories = [];
    } else {
      selectedCategories = [...database.categories];
    }
  }

  function clearFilters() {
    query = "";
    selectedFreezerId = "";
    selectedOwners = [];
    selectedCategories = [];
  }

  function openBoxResult(boxId: string, cellKey: string | null = null) {
    if (!database) return;
    if (browseState.openBox(database, boxId, cellKey)) {
      void goto(resolve("/"));
    }
  }
</script>

<svelte:head>
  <title>Search | Devlin Lab -80ºC Freezers</title>
</svelte:head>

{#if database}
  <section class="flex flex-col gap-5" aria-label="Search boxes">
    <div
      class="border-border bg-card flex flex-col gap-4 rounded-lg border p-4"
    >
      <div class="relative">
        <Search
          class="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
        />
        <input
          type="search"
          aria-label="Search boxes"
          placeholder="Search..."
          bind:value={query}
          class="border-input bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring w-full rounded-md border px-9 py-2 text-sm focus:ring-2 focus:outline-none"
        />
        {#if query}
          <button
            type="button"
            aria-label="Clear search query"
            class="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer p-0.5"
            onclick={() => (query = "")}
          >
            <X />
          </button>
        {/if}
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FilterDropdown
          label="Freezer"
          allLabel="All freezers"
          options={freezerFilterOptions}
          selected={selectedFreezerId ? [selectedFreezerId] : []}
          onChange={(next) => (selectedFreezerId = next[0] ?? "")}
        />

        <FilterDropdown
          label="Owner"
          allLabel="All owners"
          options={ownerFilterOptions}
          selected={selectedOwners}
          multiple
          onChange={(next) => (selectedOwners = next)}
        />
      </div>

      {#if database.categories.length > 0}
        <div class="flex flex-col gap-1.5">
          <div class="flex items-center gap-2">
            <span
              class="text-muted-foreground text-xs font-medium tracking-wide uppercase"
            >
              Categories
            </span>
            <button
              type="button"
              class="border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors"
              onclick={toggleAllCategories}
            >
              <ToggleRight />
              Toggle all
            </button>
          </div>
          <div class="flex flex-wrap gap-1.5">
            {#each database.categories as category (category)}
              {@const isActive = selectedCategories.includes(category)}
              <button
                type="button"
                aria-pressed={isActive}
                class={[
                  "cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
                  isActive
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-secondary/50 text-secondary-foreground hover:bg-accent",
                ]}
                onclick={() => toggleCategory(category)}
              >
                {category}
              </button>
            {/each}
          </div>
        </div>
      {/if}

      {#if hasActiveFilters}
        <div class="flex justify-end">
          <button
            type="button"
            class="text-muted-foreground hover:text-foreground cursor-pointer text-xs underline"
            onclick={clearFilters}
          >
            Clear all filters
          </button>
        </div>
      {/if}
    </div>

    {#if hasActiveFilters}
      <div class="flex items-center justify-between gap-2 text-sm">
        <p class="text-muted-foreground">
          Showing
          <span class="text-foreground font-semibold">{results.length}</span>
          of {indexedBoxes.length}
          {indexedBoxes.length === 1 ? "box" : "boxes"}
        </p>
      </div>

      {#if results.length === 0}
        <div
          class="border-border text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm"
        >
          No boxes match your search.
        </div>
      {:else}
        <ul class="flex flex-col gap-3">
          {#each results as { indexed, matchedCells } (indexed.box.id)}
            {@const box = indexed.box}
            <li>
              <article
                class="border-border bg-card hover:border-foreground/30 overflow-hidden rounded-lg border transition-colors"
              >
                <button
                  type="button"
                  class="hover:bg-accent/40 flex w-full cursor-pointer flex-col gap-2.5 p-4 text-left transition-colors"
                  onclick={() => openBoxResult(box.id)}
                >
                  <div
                    class="text-muted-foreground flex flex-wrap items-center gap-1 text-xs"
                  >
                    {#each indexed.pathSegments as segment, index (index)}
                      {#if index > 0}
                        <ChevronRight class="shrink-0" />
                      {/if}
                      <span>{segment}</span>
                    {/each}
                  </div>

                  <div
                    class="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between"
                  >
                    <h2 class="text-foreground text-lg font-semibold">
                      {box.name || `Box ${box.number}`}
                    </h2>
                    <span class="text-muted-foreground shrink-0 text-xs">
                      {summarizeBoxContent(box)}
                    </span>
                  </div>

                  <div
                    class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm"
                  >
                    <span
                      class="text-muted-foreground inline-flex items-center gap-1.5"
                    >
                      <User class="shrink-0" />
                      {#if box.owner}
                        <span class="text-foreground">{box.owner}</span>
                      {:else}
                        <span class="italic">Unassigned</span>
                      {/if}
                    </span>

                    {#if box.categories.length > 0}
                      <div class="flex flex-wrap gap-1">
                        {#each box.categories as category (category)}
                          <span
                            class="bg-secondary text-secondary-foreground rounded-full px-2 py-0.5 text-xs font-medium"
                          >
                            {category}
                          </span>
                        {/each}
                      </div>
                    {/if}
                  </div>

                  {#if box.override.trim()}
                    <p class="text-foreground line-clamp-2 text-sm">
                      <span class="text-muted-foreground font-medium">
                        Override:
                      </span>
                      {box.override}
                    </p>
                  {/if}

                  {#if box.notes.trim()}
                    <p class="text-muted-foreground line-clamp-2 text-xs">
                      {box.notes}
                    </p>
                  {/if}
                </button>

                {#if matchedCells.length > 0}
                  <div
                    class="border-border bg-muted/30 flex flex-wrap items-center gap-1.5 border-t px-4 py-2.5"
                  >
                    <span class="text-muted-foreground text-xs font-medium">
                      Matching cells:
                    </span>
                    {#each matchedCells.slice(0, MAX_MATCHED_CELLS_SHOWN) as cell (cell.key)}
                      <button
                        type="button"
                        class="border-border bg-background text-foreground hover:bg-accent inline-flex max-w-56 cursor-pointer items-center gap-1 rounded border px-2 py-0.5 text-xs transition-colors"
                        onclick={() => openBoxResult(box.id, cell.key)}
                      >
                        <span
                          class="text-muted-foreground shrink-0 font-mono font-semibold"
                        >
                          {cell.key}
                        </span>
                        <span class="truncate">{cell.value}</span>
                      </button>
                    {/each}
                    {#if matchedCells.length > MAX_MATCHED_CELLS_SHOWN}
                      <span class="text-muted-foreground text-xs">
                        +{matchedCells.length - MAX_MATCHED_CELLS_SHOWN} more
                      </span>
                    {/if}
                  </div>
                {/if}
              </article>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </section>
{/if}
