<script lang="ts">
  import {
    Code,
    ExternalLink,
    FileSpreadsheet,
    Menu,
    Moon,
    RefreshCw,
    Sun,
  } from "@lucide/svelte";
  import { cubicOut } from "svelte/easing";
  import { fly } from "svelte/transition";

  const REPOSITORY_URL = "https://github.com/josephlou5/freezer-inventory";

  interface Props {
    isLoading: boolean;
    isDark: boolean;
    spreadsheetUrl?: string;
    onRefresh: () => void;
    onToggleTheme: () => void;
  }

  const {
    isLoading,
    isDark,
    spreadsheetUrl = "",
    onRefresh,
    onToggleTheme,
  }: Props = $props();

  let isOpen = $state(false);
  let container = $state<HTMLElement | null>(null);
  let triggerButton = $state<HTMLButtonElement | null>(null);

  function close() {
    isOpen = false;
  }

  function handleRefresh() {
    close();
    onRefresh();
  }

  function handleToggleTheme() {
    close();
    onToggleTheme();
  }

  function handleWindowClick(event: MouseEvent) {
    if (!isOpen || !container) return;
    if (event.target instanceof Node && !container.contains(event.target)) {
      close();
    }
  }

  function handleWindowKeydown(event: KeyboardEvent) {
    if (!isOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      triggerButton?.focus();
    }
  }
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleWindowKeydown} />

<div bind:this={container} class="relative">
  <button
    bind:this={triggerButton}
    type="button"
    aria-label="Menu"
    title="Menu"
    aria-haspopup="menu"
    aria-expanded={isOpen}
    class="border-border bg-card text-foreground hover:bg-accent inline-flex cursor-pointer items-center justify-center rounded-md border p-2 text-sm transition-colors"
    onclick={() => {
      isOpen = !isOpen;
    }}
  >
    <Menu />
  </button>

  {#if isOpen}
    <div
      role="menu"
      aria-label="Menu"
      transition:fly={{ y: -4, duration: 150, easing: cubicOut }}
      class="border-border bg-popover text-popover-foreground absolute top-full right-0 z-30 mt-1.5 min-w-60 rounded-lg border p-1 shadow-md"
    >
      <button
        type="button"
        role="menuitem"
        disabled={isLoading}
        class="hover:bg-accent hover:text-accent-foreground flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        onclick={handleRefresh}
      >
        <RefreshCw class={isLoading ? "animate-spin" : ""} />
        <span>{isLoading ? "Refreshing..." : "Refresh data"}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        class="hover:bg-accent hover:text-accent-foreground flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors"
        onclick={handleToggleTheme}
      >
        {#if isDark}
          <Sun />
          <span>Light mode</span>
        {:else}
          <Moon />
          <span>Dark mode</span>
        {/if}
      </button>

      <div role="separator" class="bg-border my-1 h-px"></div>

      <!-- External URLs cannot use SvelteKit `resolve()`. -->
      <!-- eslint-disable svelte/no-navigation-without-resolve -->
      {#if spreadsheetUrl}
        <a
          role="menuitem"
          href={spreadsheetUrl}
          target="_blank"
          rel="noopener noreferrer"
          class="hover:bg-accent hover:text-accent-foreground flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors"
          onclick={close}
        >
          <FileSpreadsheet class="shrink-0" />
          <span>Open spreadsheet</span>
          <ExternalLink
            class="text-muted-foreground ml-auto shrink-0 text-xs"
          />
        </a>
      {/if}

      <a
        role="menuitem"
        href={REPOSITORY_URL}
        target="_blank"
        rel="noopener noreferrer"
        class="hover:bg-accent hover:text-accent-foreground flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors"
        onclick={close}
      >
        <Code class="shrink-0" />
        <span class="flex flex-col">
          <span>GitHub</span>
          <span class="text-muted-foreground text-xs">
            Report issues or feedback
          </span>
        </span>
        <ExternalLink class="text-muted-foreground ml-auto shrink-0 text-xs" />
      </a>
      <!-- eslint-enable svelte/no-navigation-without-resolve -->
    </div>
  {/if}
</div>
