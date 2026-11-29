<script lang="ts">
  import { Check } from "@lucide/svelte";

  interface Props {
    label: string;
    selected: boolean;
    disabled?: boolean;
    variant?: "default" | "muted";
    onToggle: () => void;
  }

  const {
    label,
    selected,
    disabled = false,
    variant = "default",
    onToggle,
  }: Props = $props();
</script>

<button
  type="button"
  aria-pressed={selected}
  {disabled}
  class={[
    "inline-flex cursor-pointer items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50",
    selected
      ? "border-primary bg-primary text-primary-foreground"
      : variant === "muted"
        ? "border-border bg-background text-secondary-foreground hover:bg-accent"
        : "border-border bg-secondary/50 text-secondary-foreground hover:bg-accent",
  ]}
  onclick={onToggle}
>
  <span
    aria-hidden="true"
    class={[
      "inline-flex shrink-0 items-center overflow-hidden transition-all duration-200 ease-out",
      selected
        ? "mr-1 w-3 scale-100 opacity-100"
        : "mr-0 w-0 scale-50 opacity-0",
    ]}
  >
    <Check class="shrink-0" strokeWidth={2.5} />
  </span>
  <span>{label}</span>
</button>
