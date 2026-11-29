<script lang="ts">
  import { Check } from "@lucide/svelte";
  import { cubicOut } from "svelte/easing";
  import { fly } from "svelte/transition";

  interface Props {
    id: string;
    value: string;
    options: string[];
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
    onChange: (next: string) => void;
  }

  const {
    id,
    value,
    options,
    placeholder = "",
    required = false,
    disabled = false,
    onChange,
  }: Props = $props();

  let isOpen = $state(false);
  let activeIndex = $state(-1);
  let container = $state<HTMLElement | null>(null);
  let inputEl = $state<HTMLInputElement | null>(null);

  const listboxId = $derived(`${id}-listbox`);

  const filteredOptions = $derived.by(() => {
    const query = value.trim().toLowerCase();
    if (!query) return options;
    return options.filter((option) => option.toLowerCase().includes(query));
  });

  const showDropdown = $derived(
    isOpen && !disabled && filteredOptions.length > 0
  );

  function selectOption(option: string) {
    onChange(option);
    isOpen = false;
    activeIndex = -1;
    inputEl?.focus();
  }

  function handleInput(event: Event) {
    const target = event.currentTarget as HTMLInputElement;
    onChange(target.value);
    isOpen = true;
    activeIndex = -1;
  }

  function handleKeydown(event: KeyboardEvent) {
    if (disabled) return;

    if (event.key === "ArrowDown") {
      if (filteredOptions.length === 0) return;
      event.preventDefault();
      isOpen = true;
      activeIndex =
        activeIndex < filteredOptions.length - 1 ? activeIndex + 1 : 0;
      return;
    }

    if (event.key === "ArrowUp") {
      if (filteredOptions.length === 0) return;
      event.preventDefault();
      isOpen = true;
      activeIndex =
        activeIndex > 0 ? activeIndex - 1 : filteredOptions.length - 1;
      return;
    }

    if (event.key === "Enter" && showDropdown && activeIndex >= 0) {
      const chosen = filteredOptions[activeIndex];
      if (chosen !== undefined) {
        event.preventDefault();
        selectOption(chosen);
      }
      return;
    }

    if (event.key === "Escape" && showDropdown) {
      event.preventDefault();
      event.stopPropagation();
      isOpen = false;
      activeIndex = -1;
      return;
    }

    if (event.key === "Tab") {
      isOpen = false;
      activeIndex = -1;
    }
  }

  function handleWindowClick(event: MouseEvent) {
    if (!isOpen || !container) return;
    if (event.target instanceof Node && !container.contains(event.target)) {
      isOpen = false;
      activeIndex = -1;
    }
  }
</script>

<svelte:window onclick={handleWindowClick} />

<div bind:this={container} class="relative">
  <input
    bind:this={inputEl}
    {id}
    type="text"
    role="combobox"
    autocomplete="off"
    aria-autocomplete="list"
    aria-expanded={showDropdown}
    aria-controls={showDropdown ? listboxId : undefined}
    aria-activedescendant={showDropdown && activeIndex >= 0
      ? `${listboxId}-option-${activeIndex}`
      : undefined}
    {placeholder}
    {required}
    {disabled}
    {value}
    onfocus={() => {
      if (!disabled) {
        isOpen = true;
        activeIndex = -1;
      }
    }}
    oninput={handleInput}
    onkeydown={handleKeydown}
    class="border-input bg-background text-foreground placeholder:text-muted-foreground focus:ring-ring w-full rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none disabled:opacity-50"
  />

  {#if showDropdown}
    <div
      transition:fly={{ y: -6, duration: 130, easing: cubicOut }}
      id={listboxId}
      role="listbox"
      class="border-border bg-popover text-popover-foreground absolute top-full left-0 z-20 mt-1.5 max-h-48 w-full overflow-y-auto rounded-lg border p-1 shadow-md"
    >
      {#each filteredOptions as option, index (option)}
        {@const isExactMatch =
          option.toLowerCase() === value.trim().toLowerCase()}
        {@const isHighlighted = index === activeIndex}
        <button
          id={`${listboxId}-option-${index}`}
          type="button"
          role="option"
          aria-selected={isExactMatch}
          class={[
            "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
            isHighlighted || isExactMatch
              ? "bg-accent text-accent-foreground font-medium"
              : "hover:bg-accent/60 text-popover-foreground",
          ]}
          onmousedown={(event) => event.preventDefault()}
          onmouseenter={() => (activeIndex = index)}
          onclick={() => selectOption(option)}
        >
          <span class="flex w-4 shrink-0 items-center justify-center">
            {#if isExactMatch}
              <Check />
            {/if}
          </span>
          <span class="truncate">{option}</span>
        </button>
      {/each}
    </div>
  {/if}
</div>
