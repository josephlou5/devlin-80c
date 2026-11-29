<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    text?: string;
    children: Snippet;
  }

  const { text, children }: Props = $props();
</script>

<span class="group relative inline-flex">
  {@render children()}

  {#if text}
    <span
      role="tooltip"
      class="border-border bg-popover text-popover-foreground pointer-events-none invisible absolute bottom-full left-0 z-40 mb-2 w-max max-w-64 translate-y-1 rounded-md border px-2.5 py-1.5 text-xs/snug font-normal opacity-0 shadow-md transition-all duration-150 ease-out group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 sm:left-1/2 sm:-translate-x-1/2"
    >
      {text}
    </span>
  {/if}
</span>
