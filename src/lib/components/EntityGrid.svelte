<script lang="ts">
  import { ChevronRight, Pencil, Plus, Trash2 } from "@lucide/svelte";

  import Tooltip from "$components/Tooltip.svelte";

  export interface EntityCardItem {
    id: string;
    label: string;
    sublabel?: string;
    meta?: string;
    tags?: string[];
    editAriaLabel?: string;
    onEdit?: () => void;
  }

  interface Props {
    title: string;
    items: EntityCardItem[];
    emptyMessage: string;
    onSelect: (id: string) => void;
    addLabel?: string;
    onAdd?: () => void;
    editLabel?: string;
    onEdit?: () => void;
    deleteLabel?: string;
    canDelete?: boolean;
    deleteDisabledReason?: string;
    onDelete?: () => void;
  }

  const {
    title,
    items,
    emptyMessage,
    onSelect,
    addLabel,
    onAdd,
    editLabel,
    onEdit,
    deleteLabel,
    canDelete = true,
    deleteDisabledReason,
    onDelete,
  }: Props = $props();
</script>

<section class="flex flex-col gap-3" aria-label={title}>
  <div class="flex flex-wrap items-center justify-between gap-2">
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

    <div class="flex flex-wrap items-center gap-2">
      {#if deleteLabel && onDelete}
        <Tooltip text={canDelete ? undefined : deleteDisabledReason}>
          <button
            type="button"
            disabled={!canDelete}
            class="border-destructive/40 bg-card text-destructive enabled:hover:bg-destructive/10 inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            onclick={onDelete}
          >
            <Trash2 />
            {deleteLabel}
          </button>
        </Tooltip>
      {/if}

      {#if editLabel && onEdit}
        <button
          type="button"
          class="border-border bg-card text-foreground hover:bg-accent inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors"
          onclick={onEdit}
        >
          <Pencil />
          {editLabel}
        </button>
      {/if}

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
        <li class="relative">
          <button
            type="button"
            class={[
              "group border-border bg-card text-card-foreground hover:border-primary/45 hover:bg-accent/50 flex size-full cursor-pointer flex-col justify-between gap-3 rounded-lg border p-4 text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm",
              item.onEdit && "pr-11",
            ]}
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

          {#if item.onEdit}
            <button
              type="button"
              aria-label={item.editAriaLabel ?? `Edit ${item.label}`}
              title={item.editAriaLabel ?? `Edit ${item.label}`}
              class="text-muted-foreground hover:bg-accent hover:text-foreground absolute top-2.5 right-2.5 cursor-pointer rounded-md p-1.5 text-sm transition-colors"
              onclick={item.onEdit}
            >
              <Pencil />
            </button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>
