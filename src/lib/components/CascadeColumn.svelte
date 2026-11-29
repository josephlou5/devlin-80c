<script lang="ts">
  export interface CascadeItem {
    id: string;
    label: string;
    sublabel?: string;
    badge?: string;
  }

  interface Props {
    title: string;
    items: CascadeItem[];
    selectedId: string | null;
    emptyMessage: string;
    disabled?: boolean;
    onSelect: (id: string) => void;
  }

  const {
    title,
    items,
    selectedId,
    emptyMessage,
    disabled = false,
    onSelect,
  }: Props = $props();
</script>

<section
  class="border-border bg-card flex flex-col overflow-hidden rounded-lg border"
  aria-label={title}
>
  <div
    class="border-border bg-muted/50 flex items-center justify-between border-b px-3 py-2"
  >
    <h2 class="text-foreground text-sm font-semibold tracking-tight">
      {title}
    </h2>
    {#if !disabled}
      <span
        class="bg-secondary text-secondary-foreground rounded-full px-2 py-0.5 text-xs font-medium"
      >
        {items.length}
      </span>
    {/if}
  </div>

  <div class="max-h-72 min-h-40 flex-1 overflow-y-auto p-1.5">
    {#if disabled || items.length === 0}
      <div
        class="text-muted-foreground flex h-full min-h-36 items-center justify-center px-3 text-center text-sm"
      >
        {emptyMessage}
      </div>
    {:else}
      <ul class="flex flex-col gap-1">
        {#each items as item (item.id)}
          {@const isSelected = selectedId === item.id}
          <li>
            <button
              type="button"
              aria-pressed={isSelected}
              class={[
                "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors",
                isSelected
                  ? "bg-primary text-primary-foreground"
                  : "text-foreground hover:bg-accent hover:text-accent-foreground",
              ]}
              onclick={() => onSelect(item.id)}
            >
              <div class="min-w-0 flex-1">
                <div class="truncate font-medium">{item.label}</div>
                {#if item.sublabel}
                  <div
                    class={[
                      "truncate text-xs",
                      isSelected
                        ? "text-primary-foreground/80"
                        : "text-muted-foreground",
                    ]}
                  >
                    {item.sublabel}
                  </div>
                {/if}
              </div>
              {#if item.badge}
                <span
                  class={[
                    "shrink-0 rounded px-1.5 py-0.5 font-mono text-xs",
                    isSelected
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : "bg-muted text-muted-foreground",
                  ]}
                >
                  {item.badge}
                </span>
              {/if}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</section>
