<script lang="ts">
  import { TriangleAlert } from "@lucide/svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, scale } from "svelte/transition";

  interface Props {
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    onConfirm: () => void;
    onCancel: () => void;
  }

  const {
    title,
    message,
    confirmLabel = "Discard changes",
    cancelLabel = "Keep editing",
    onConfirm,
    onCancel,
  }: Props = $props();

  function handleWindowKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<div
  transition:fade={{ duration: 140 }}
  class="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4"
  role="presentation"
  onclick={(event) => {
    if (event.target === event.currentTarget) {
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

    <div class="mt-5 flex justify-end gap-2">
      <button
        type="button"
        class="border-border bg-background text-foreground hover:bg-accent cursor-pointer rounded-md border px-3.5 py-2 text-sm font-medium transition-colors"
        onclick={onCancel}
      >
        {cancelLabel}
      </button>
      <button
        type="button"
        class="bg-destructive hover:bg-destructive/90 cursor-pointer rounded-md px-3.5 py-2 text-sm font-medium text-white transition-colors"
        onclick={onConfirm}
      >
        {confirmLabel}
      </button>
    </div>
  </div>
</div>
