<script lang="ts">
  import {
    ExternalLink,
    FileSpreadsheet,
    Menu,
    Moon,
    RefreshCw,
    Sun,
  } from "@lucide/svelte";
  import { cubicOut } from "svelte/easing";
  import { fly } from "svelte/transition";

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
      class="border-border bg-popover text-popover-foreground absolute top-full right-0 z-30 mt-1.5 min-w-52 rounded-lg border p-1 shadow-md"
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

      {#if spreadsheetUrl}
        <div role="separator" class="bg-border my-1 h-px"></div>
        <!-- External Google Sheets URL cannot use SvelteKit `resolve()`. -->
        <!-- eslint-disable svelte/no-navigation-without-resolve -->
        <a
          role="menuitem"
          href={spreadsheetUrl}
          target="_blank"
          rel="noopener noreferrer"
          class="hover:bg-accent hover:text-accent-foreground flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors"
          onclick={close}
        >
          <FileSpreadsheet />
          <span>Open spreadsheet</span>
          <ExternalLink class="text-muted-foreground ml-auto text-xs" />
        </a>
        <!-- eslint-enable svelte/no-navigation-without-resolve -->
      {/if}
    </div>
  {/if}
</div>
