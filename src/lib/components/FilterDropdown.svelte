<script lang="ts">
  import { Check, ChevronDown } from "@lucide/svelte";
  import { cubicOut } from "svelte/easing";
  import { fly } from "svelte/transition";

  export interface FilterOption {
    value: string;
    label: string;
  }

  interface Props {
    label: string;
    allLabel: string;
    options: FilterOption[];
    selected: string[];
    multiple?: boolean;
    onChange: (next: string[]) => void;
  }

  const {
    label,
    allLabel,
    options,
    selected,
    multiple = false,
    onChange,
  }: Props = $props();

  let isOpen = $state(false);
  let container = $state<HTMLElement | null>(null);

  const triggerText = $derived.by(() => {
    if (selected.length === 0) return allLabel;
    if (selected.length === 1) {
      return (
        options.find((option) => option.value === selected[0])?.label ??
        selected[0]
      );
    }
    return `${selected.length} selected`;
  });

  function selectAll() {
    onChange([]);
    if (!multiple) isOpen = false;
  }

  function handleOptionClick(value: string) {
    if (!multiple) {
      onChange([value]);
      isOpen = false;
      return;
    }

    if (selected.includes(value)) {
      onChange(selected.filter((item) => item !== value));
    } else {
      onChange([...selected, value]);
    }
  }

  function handleWindowClick(event: MouseEvent) {
    if (!isOpen || !container) return;
    if (event.target instanceof Node && !container.contains(event.target)) {
      isOpen = false;
    }
  }

  function handleWindowKeydown(event: KeyboardEvent) {
    if (event.key === "Escape" && isOpen) {
      isOpen = false;
    }
  }
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleWindowKeydown} />

<div bind:this={container} class="relative flex flex-col gap-1">
  <span
    class="text-muted-foreground text-xs font-medium tracking-wide uppercase"
  >
    {label}
  </span>

  <button
    type="button"
    aria-haspopup="menu"
    aria-expanded={isOpen}
    class={[
      "inline-flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border py-1.5 pr-3.5 pl-3 text-sm font-medium transition-colors",
      selected.length > 0
        ? "border-primary/50 bg-accent/60 text-foreground hover:bg-accent"
        : "border-input bg-background text-foreground hover:bg-accent/50",
    ]}
    onclick={() => (isOpen = !isOpen)}
  >
    <span class="truncate">{triggerText}</span>
    <ChevronDown
      class={[
        "text-muted-foreground shrink-0 transition-transform",
        isOpen && "rotate-180",
      ]}
    />
  </button>

  {#if isOpen}
    <div
      transition:fly={{ y: -6, duration: 140, easing: cubicOut }}
      role="menu"
      class="border-border bg-popover text-popover-foreground absolute top-full left-0 z-20 mt-1.5 max-h-72 w-full min-w-52 overflow-y-auto rounded-lg border p-1 shadow-md"
    >
      <button
        type="button"
        role={multiple ? "menuitemcheckbox" : "menuitemradio"}
        aria-checked={selected.length === 0}
        class={[
          "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
          selected.length === 0
            ? "bg-accent text-accent-foreground font-medium"
            : "hover:bg-accent/60 text-popover-foreground",
        ]}
        onclick={selectAll}
      >
        <span class="flex w-4 shrink-0 items-center justify-center">
          {#if selected.length === 0}
            <Check />
          {/if}
        </span>
        <span class="truncate">{allLabel}</span>
      </button>

      {#if options.length > 0}
        <div class="bg-border my-1 h-px"></div>
      {/if}

      {#each options as option (option.value)}
        {@const isSelected = selected.includes(option.value)}
        <button
          type="button"
          role={multiple ? "menuitemcheckbox" : "menuitemradio"}
          aria-checked={isSelected}
          class={[
            "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
            isSelected
              ? "bg-accent text-accent-foreground font-medium"
              : "hover:bg-accent/60 text-popover-foreground",
          ]}
          onclick={() => handleOptionClick(option.value)}
        >
          <span class="flex w-4 shrink-0 items-center justify-center">
            {#if isSelected}
              <Check />
            {/if}
          </span>
          <span class="truncate">{option.label}</span>
        </button>
      {/each}
    </div>
  {/if}
</div>
