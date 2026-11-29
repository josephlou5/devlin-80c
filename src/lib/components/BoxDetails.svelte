<script lang="ts">
  import { type Box, GRID_COLS, GRID_ROWS } from "$lib/types";

  interface Props {
    box: Box;
    locationPath: string;
  }

  const { box, locationPath }: Props = $props();

  let selectedCellKey = $state<string | null>(null);

  const filledCount = $derived(
    box.grid.reduce(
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
      value: box.grid[rowIndex]?.[colIndex] ?? "",
    };
  });

  $effect(() => {
    // Reset cell inspection whenever a different box is selected.
    void box.id;
    selectedCellKey = null;
  });
</script>

<section
  class="border-border bg-card flex flex-col gap-6 rounded-lg border p-5"
  aria-label="Box details"
>
  <div
    class="border-border flex flex-col gap-1 border-b pb-4 sm:flex-row sm:items-start sm:justify-between"
  >
    <div class="min-w-0">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="text-foreground text-2xl font-bold tracking-tight">
          {box.name || `Box ${box.number}`}
        </h2>
        <span
          class="bg-secondary text-secondary-foreground rounded-md px-2 py-0.5 font-mono text-sm font-medium"
        >
          {box.id}
        </span>
      </div>
      <p class="text-muted-foreground mt-1 text-sm">{locationPath}</p>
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
        {#if box.categories.length > 0}
          {#each box.categories as category (category)}
            <span
              class="bg-secondary text-secondary-foreground rounded-full px-2.5 py-0.5 text-xs font-medium"
            >
              {category}
            </span>
          {/each}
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
    <div class="flex items-baseline justify-between gap-2">
      <h3 class="text-foreground text-sm font-semibold">
        Override (Whole-Box Content)
      </h3>
    </div>
    <div
      class={[
        "rounded-md border p-3 text-sm whitespace-pre-wrap",
        box.override.trim()
          ? "border-border bg-muted/40 text-foreground"
          : "border-border text-muted-foreground border-dashed italic",
      ]}
    >
      {box.override.trim() ? box.override : "None"}
    </div>
  </div>

  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3 class="text-foreground text-sm font-semibold">9x9 Grid (A1-I9)</h3>
      <span class="text-muted-foreground text-xs">
        {filledCount} / 81 filled
      </span>
    </div>

    {#if selectedCell}
      <div
        class="border-border bg-muted/50 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
      >
        <div class="flex items-baseline gap-2">
          <span class="text-foreground font-mono font-semibold">
            {selectedCell.key}:
          </span>
          <span class="text-foreground whitespace-pre-wrap">
            {#if selectedCell.value.trim()}
              {selectedCell.value}
            {:else}
              <span class="text-muted-foreground italic">Empty</span>
            {/if}
          </span>
        </div>
        <button
          type="button"
          class="text-muted-foreground hover:text-foreground cursor-pointer text-xs underline"
          onclick={() => (selectedCellKey = null)}
        >
          Clear selection
        </button>
      </div>
    {/if}

    <div class="overflow-x-auto">
      <table class="w-full min-w-180 table-fixed border-collapse">
        <thead>
          <tr>
            <th class="text-muted-foreground w-9 p-1.5 text-xs font-semibold">
              <span class="sr-only">Row</span>
            </th>
            {#each GRID_COLS as col (col)}
              <th
                scope="col"
                class="text-muted-foreground p-1.5 text-center font-mono text-xs font-semibold"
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
                class="text-muted-foreground p-1.5 text-center font-mono text-xs font-semibold"
              >
                {rowLetter}
              </th>
              {#each GRID_COLS as col, colIndex (col)}
                {@const cellKey = `${rowLetter}${col}`}
                {@const cellValue = box.grid[rowIndex]?.[colIndex] ?? ""}
                {@const hasValue = cellValue.trim().length > 0}
                {@const isSelected = selectedCellKey === cellKey}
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
                        : hasValue
                          ? "bg-secondary/60 text-foreground hover:bg-accent"
                          : "bg-background text-muted-foreground/60 hover:bg-muted/40",
                    ]}
                    onclick={() =>
                      (selectedCellKey = isSelected ? null : cellKey)}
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
                      <span class="line-clamp-2 leading-tight font-medium">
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
</section>
