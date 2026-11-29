<script lang="ts">
  import { CircleAlert, LoaderCircle, Save, X } from "@lucide/svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, scale, slide } from "svelte/transition";

  import { db } from "$lib/database.svelte";
  import type { Freezer } from "$lib/types";
  import { unsavedChanges } from "$lib/unsavedChanges.svelte";

  interface Props {
    freezer: Freezer;
    onClose: () => void;
    onSaved: () => void;
  }

  const { freezer, onClose, onSaved }: Props = $props();

  let name = $derived(freezer.name);
  let isSubmitting = $state(false);
  let isSaved = $state(false);
  let errorMessage = $state<string | null>(null);

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (isSubmitting) return;

    errorMessage = null;
    isSubmitting = true;
    try {
      await db.updateEntity({
        kind: "freezer",
        id: freezer.id,
        name: name.trim(),
      });
      isSaved = true;
      onSaved();
    } catch (error) {
      errorMessage =
        error instanceof Error
          ? error.message
          : String(error ?? "Failed to save freezer.");
    } finally {
      isSubmitting = false;
    }
  }

  const hasUnsavedChanges = $derived(
    !isSaved && name.trim() !== freezer.name.trim()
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
    aria-labelledby="edit-freezer-dialog-title"
    class="border-border bg-card text-card-foreground max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg border shadow-xl"
  >
    <div
      class="border-border flex items-center justify-between gap-3 border-b px-5 py-4"
    >
      <div>
        <h2
          id="edit-freezer-dialog-title"
          class="text-foreground text-lg font-semibold tracking-tight"
        >
          Edit Freezer
        </h2>
        <p class="text-muted-foreground mt-0.5 font-mono text-xs">
          {freezer.id}
        </p>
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
          for="edit-freezer-number"
          class="text-muted-foreground text-xs font-medium tracking-wide uppercase"
        >
          Freezer Number
        </label>
        <input
          id="edit-freezer-number"
          type="text"
          value={String(freezer.number)}
          disabled
          readonly
          class="border-input bg-muted text-muted-foreground w-full cursor-not-allowed rounded-md border px-3 py-2 text-sm font-medium"
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <label
          for="edit-freezer-name"
          class="text-muted-foreground text-xs font-medium tracking-wide uppercase"
        >
          Freezer Name
        </label>
        <input
          id="edit-freezer-name"
          type="text"
          placeholder={`Freezer ${freezer.number}`}
          disabled={isSubmitting}
          bind:value={name}
          class="border-input bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring w-full rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none disabled:opacity-50"
        />
      </div>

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
            Saving...
          {:else}
            <Save />
            Save
          {/if}
        </button>
      </div>
    </form>
  </div>
</div>
