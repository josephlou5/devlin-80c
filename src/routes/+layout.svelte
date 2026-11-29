<script lang="ts">
  import "../app.css";

  import {
    CircleAlert,
    FolderTree,
    Moon,
    RefreshCw,
    Search,
    Sun,
  } from "@lucide/svelte";
  import { onMount } from "svelte";

  import { afterNavigate, beforeNavigate, goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import ConfirmDialog from "$components/ConfirmDialog.svelte";
  import { db } from "$lib/database.svelte";
  import { navState } from "$lib/navigation.svelte";
  import { theme } from "$lib/theme.svelte";
  import { unsavedChanges } from "$lib/unsavedChanges.svelte";

  const { children } = $props();

  const isSearchRoute = $derived(page.route.id === "/search");

  onMount(() => {
    db.ensureLoaded();
    navState.initAppsScriptHistorySync();
  });

  beforeNavigate((navigation) => {
    if (unsavedChanges.consumeNavigationBypass()) return;
    if (!unsavedChanges.hasUnsavedChanges()) return;

    navigation.cancel();
    if (navigation.type === "leave") {
      // Browser tab close/reload uses native `beforeunload` when cancelled.
      return;
    }

    const targetHash = navigation.to?.url.hash;
    const delta = navigation.delta;
    const navType = navigation.type;
    unsavedChanges.promptDiscard(() => {
      unsavedChanges.bypassNextNavigation();
      if (navType === "popstate" && typeof delta === "number") {
        history.go(delta);
      } else if (targetHash !== undefined) {
        // `targetHash` is SvelteKit's resolved destination hash for the
        // intercepted navigation.
        // eslint-disable-next-line svelte/no-navigation-without-resolve
        void goto(targetHash || resolve("/[[id]]/[[cell]]", {}));
      }
    });
  });

  afterNavigate((navigation) => {
    navState.syncRouteToAppsScript(navigation.to?.url.hash ?? "", {
      replace: navigation.type === "enter",
    });
  });
</script>

<svelte:head>
  <title>Devlin Lab -80ºC Freezers</title>
</svelte:head>

<main class="p-6">
  <div class="mx-auto flex flex-col gap-5" style="max-width: 1250px;">
    <header
      class="border-border flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <h1 class="text-foreground text-3xl font-bold tracking-tight">
          Devlin Lab -80ºC Freezers
        </h1>
        {#if db.data?.spreadsheetName}
          <p class="text-muted-foreground mt-1 text-sm">
            {db.data.spreadsheetName}
          </p>
        {/if}
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <nav
          aria-label="Primary"
          class="border-border bg-muted/40 inline-flex rounded-md border p-0.5"
        >
          <a
            href={resolve("/[[id]]/[[cell]]", navState.lastBrowseParams)}
            aria-current={!isSearchRoute ? "page" : undefined}
            class={[
              "inline-flex items-center gap-1.5 rounded px-3 py-1 text-sm font-medium transition-colors",
              !isSearchRoute
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            ]}
          >
            <FolderTree />
            Browse
          </a>
          <!-- eslint-disable svelte/no-navigation-without-resolve -->
          <a
            href={`${resolve("/search")}${navState.lastSearchQuery}`}
            aria-current={isSearchRoute ? "page" : undefined}
            class={[
              "inline-flex items-center gap-1.5 rounded px-3 py-1 text-sm font-medium transition-colors",
              isSearchRoute
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            ]}
          >
            <Search />
            Search
          </a>
          <!-- eslint-enable svelte/no-navigation-without-resolve -->
        </nav>

        <button
          type="button"
          disabled={db.isLoading}
          class="border-border bg-card text-foreground hover:bg-accent inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          onclick={() => unsavedChanges.confirmDiscard(() => void db.load())}
        >
          <RefreshCw class={db.isLoading ? "animate-spin" : ""} />
          {db.isLoading ? "Loading..." : "Refresh"}
        </button>

        <button
          type="button"
          aria-label={theme.isDark
            ? "Switch to light mode"
            : "Switch to dark mode"}
          title={theme.isDark ? "Switch to light mode" : "Switch to dark mode"}
          class="border-border bg-card text-foreground hover:bg-accent inline-flex cursor-pointer items-center justify-center rounded-md border p-2 text-sm transition-colors"
          onclick={() => theme.toggle()}
        >
          {#if theme.isDark}
            <Sun />
          {:else}
            <Moon />
          {/if}
        </button>
      </div>
    </header>

    {#if db.errorMessage}
      <div
        role="alert"
        class="border-destructive/40 bg-destructive/10 text-destructive flex items-start justify-between gap-3 rounded-lg border p-4 text-sm"
      >
        <div class="flex items-start gap-2.5">
          <CircleAlert class="mt-0.5 shrink-0" />
          <div>
            <p class="font-semibold">Failed to load spreadsheet data</p>
            <p class="mt-0.5">{db.errorMessage}</p>
          </div>
        </div>
        <button
          type="button"
          class="border-destructive/40 hover:bg-destructive/10 shrink-0 cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium"
          onclick={() => void db.load()}
        >
          Retry
        </button>
      </div>
    {:else if db.isLoading && !db.data}
      <div
        class="border-border bg-card text-muted-foreground flex items-center justify-center gap-2.5 rounded-lg border p-12 text-sm"
      >
        <RefreshCw class="animate-spin" />
        Loading freezer inventory...
      </div>
    {:else if db.data}
      {@render children()}
    {/if}
  </div>
</main>

{#if unsavedChanges.pendingPrompt}
  <ConfirmDialog
    title={unsavedChanges.pendingPrompt.title}
    message={unsavedChanges.pendingPrompt.message}
    confirmLabel={unsavedChanges.pendingPrompt.confirmLabel}
    cancelLabel={unsavedChanges.pendingPrompt.cancelLabel}
    onConfirm={unsavedChanges.pendingPrompt.onConfirm}
    onCancel={() => unsavedChanges.cancelPrompt()}
  />
{/if}
