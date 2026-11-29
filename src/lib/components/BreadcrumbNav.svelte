<script lang="ts">
  import { Check, ChevronDown, ChevronRight } from "@lucide/svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";

  export interface BreadcrumbOption {
    id: string;
    label: string;
    sublabel?: string;
  }

  export interface BreadcrumbLevel {
    key: string;
    label: string;
    allLabel: string;
    selectedId: string;
    options: BreadcrumbOption[];
    onSelect: (id: string) => void;
    onSelectAll: () => void;
  }

  interface Props {
    levels: BreadcrumbLevel[];
  }

  const { levels }: Props = $props();

  let openKey = $state<string | null>(null);
  let navElement = $state<HTMLElement | null>(null);

  function toggleMenu(key: string) {
    openKey = openKey === key ? null : key;
  }

  function handleSelect(level: BreadcrumbLevel, id: string) {
    openKey = null;
    level.onSelect(id);
  }

  function handleSelectAll(level: BreadcrumbLevel) {
    openKey = null;
    level.onSelectAll();
  }

  function handleWindowClick(event: MouseEvent) {
    if (!openKey || !navElement) return;
    if (event.target instanceof Node && !navElement.contains(event.target)) {
      openKey = null;
    }
  }

  function handleWindowKeydown(event: KeyboardEvent) {
    if (event.key === "Escape" && openKey) {
      openKey = null;
    }
  }
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleWindowKeydown} />

<nav
  in:fly={{ y: -6, duration: 150, easing: cubicOut }}
  out:fade={{ duration: 100 }}
  bind:this={navElement}
  aria-label="Freezer location"
  class="flex flex-wrap items-center gap-1.5"
>
  {#each levels as level, index (level.key)}
    {@const isOpen = openKey === level.key}
    {@const isLast = index === levels.length - 1}
    <div
      in:fly={{ x: -8, duration: 160, easing: cubicOut }}
      out:fade={{ duration: 100 }}
      class="inline-flex items-center gap-1.5"
    >
      {#if index > 0}
        <ChevronRight class="text-muted-foreground shrink-0" />
      {/if}

      <div class="relative">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={isOpen}
          class={[
            "inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm font-medium transition-colors",
            isLast
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-foreground hover:bg-accent",
          ]}
          onclick={() => toggleMenu(level.key)}
        >
          <span class="max-w-48 truncate">{level.label}</span>
          <ChevronDown
            class={["shrink-0 transition-transform", isOpen && "rotate-180"]}
          />
        </button>

        {#if isOpen}
          <div
            transition:fly={{ y: -6, duration: 140, easing: cubicOut }}
            role="menu"
            class="border-border bg-popover text-popover-foreground absolute top-full left-0 z-20 mt-1.5 max-h-72 max-w-80 min-w-56 overflow-y-auto rounded-lg border p-1 shadow-md"
          >
            <button
              type="button"
              role="menuitem"
              class="hover:bg-accent/60 text-popover-foreground flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm font-medium transition-colors"
              onclick={() => handleSelectAll(level)}
            >
              <span class="w-4 shrink-0"></span>
              <span class="truncate">{level.allLabel}</span>
            </button>
            <div class="bg-border my-1 h-px"></div>

            {#each level.options as option (option.id)}
              {@const isSelected = option.id === level.selectedId}
              <button
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                class={[
                  "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
                  isSelected
                    ? "bg-accent text-accent-foreground font-medium"
                    : "hover:bg-accent/60 text-popover-foreground",
                ]}
                onclick={() => handleSelect(level, option.id)}
              >
                <span class="flex w-4 shrink-0 items-center justify-center">
                  {#if isSelected}
                    <Check />
                  {/if}
                </span>
                <div class="min-w-0 flex-1">
                  <div class="truncate">{option.label}</div>
                  {#if option.sublabel}
                    <div class="text-muted-foreground truncate text-xs">
                      {option.sublabel}
                    </div>
                  {/if}
                </div>
              </button>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  {/each}
</nav>
