<script lang="ts">
  import { CircleAlert, LoaderCircle, TriangleAlert } from "@lucide/svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, scale, slide } from "svelte/transition";

  interface Props {
    title: string;
    message: string;
    confirmLabel?: string;
    loadingLabel?: string;
    cancelLabel?: string;
    isLoading?: boolean;
    errorMessage?: string | null;
    onConfirm: () => void;
    onCancel: () => void;
  }

  const {
    title,
    message,
    confirmLabel = "Discard changes",
    loadingLabel = "Working...",
    cancelLabel = "Keep editing",
    isLoading = false,
    errorMessage = null,
    onConfirm,
    onCancel,
  }: Props = $props();

  function handleWindowKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (!isLoading) {
        onCancel();
      }
    }
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<div
  transition:fade={{ duration: 140 }}
  class="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4"
  role="presentation"
  onclick={(event) => {
    if (event.target === event.currentTarget && !isLoading) {
      onCancel();
    }
  }}
>
  <div
    transition:scale={{
      duration: 150,
      start: 0.96,
      opacity: 0,
      easing: cubicOut,
    }}
    role="alertdialog"
    aria-modal="true"
    aria-labelledby="confirm-dialog-title"
    aria-describedby="confirm-dialog-message"
    class="border-border bg-card text-card-foreground w-full max-w-md rounded-lg border p-5 shadow-xl"
  >
    <div class="flex items-start gap-3">
      <div
        class="bg-destructive/10 text-destructive flex size-9 shrink-0 items-center justify-center rounded-full"
      >
        <TriangleAlert />
      </div>
      <div class="min-w-0 flex-1">
        <h2
          id="confirm-dialog-title"
          class="text-foreground text-base font-semibold"
        >
          {title}
        </h2>
        <p
          id="confirm-dialog-message"
          class="text-muted-foreground mt-1 text-sm"
        >
          {message}
        </p>
      </div>
    </div>

    {#if errorMessage}
      <div
        transition:slide={{ duration: 150, easing: cubicOut }}
        role="alert"
        class="border-destructive/40 bg-destructive/10 text-destructive mt-4 flex items-start gap-2 rounded-md border p-3 text-sm"
      >
        <CircleAlert class="mt-0.5 shrink-0" />
        <span>{errorMessage}</span>
      </div>
    {/if}

    <div class="mt-5 flex justify-end gap-2">
      <button
        type="button"
        disabled={isLoading}
        class="border-border bg-background text-foreground hover:bg-accent cursor-pointer rounded-md border px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        onclick={onCancel}
      >
        {cancelLabel}
      </button>
      <button
        type="button"
        disabled={isLoading}
        class="bg-destructive hover:bg-destructive/90 inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-medium text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        onclick={onConfirm}
      >
        {#if isLoading}
          <LoaderCircle class="animate-spin" />
          {loadingLabel}
        {:else}
          {confirmLabel}
        {/if}
      </button>
    </div>
  </div>
</div>
