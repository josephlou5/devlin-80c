<script lang="ts">
  import { ChevronRight, Plus } from "@lucide/svelte";

  export interface EntityCardItem {
    id: string;
    label: string;
    sublabel?: string;
    meta?: string;
    tags?: string[];
  }

  interface Props {
    title: string;
    items: EntityCardItem[];
    emptyMessage: string;
    onSelect: (id: string) => void;
    addLabel?: string;
    onAdd?: () => void;
  }

  const { title, items, emptyMessage, onSelect, addLabel, onAdd }: Props =
    $props();
</script>

<section class="flex flex-col gap-3" aria-label={title}>
  <div class="flex items-center justify-between gap-2">
    <div class="flex items-center gap-2">
      <h2 class="text-foreground text-lg font-semibold tracking-tight">
        {title}
      </h2>
      <span
        class="bg-secondary text-secondary-foreground rounded-full px-2.5 py-0.5 text-xs font-medium"
      >
        {items.length}
      </span>
    </div>

    {#if addLabel && onAdd}
      <button
        type="button"
        class="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
        onclick={onAdd}
      >
        <Plus />
        {addLabel}
      </button>
    {/if}
  </div>

  {#if items.length === 0}
    <div
      class="border-border text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm"
    >
      {emptyMessage}
    </div>
  {:else}
    <ul
      class="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
    >
      {#each items as item (item.id)}
        <li>
          <button
            type="button"
            class="group border-border bg-card text-card-foreground hover:border-foreground/30 hover:bg-accent/50 flex size-full cursor-pointer flex-col justify-between gap-3 rounded-lg border p-4 text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm"
            onclick={() => onSelect(item.id)}
          >
            <div class="min-w-0">
              <div class="truncate text-base font-semibold">
                {item.label}
              </div>
              {#if item.sublabel}
                <div class="text-muted-foreground mt-0.5 truncate text-xs">
                  {item.sublabel}
                </div>
              {/if}
            </div>

            {#if item.tags && item.tags.length > 0}
              <div class="flex flex-wrap gap-1">
                {#each item.tags as tag (tag)}
                  <span
                    class="bg-secondary text-secondary-foreground rounded-full px-2 py-0.5 text-xs"
                  >
                    {tag}
                  </span>
                {/each}
              </div>
            {/if}

            <div
              class="text-muted-foreground flex items-center justify-between text-xs"
            >
              <span>{item.meta ?? ""}</span>
              <ChevronRight
                class="shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
              />
            </div>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>
