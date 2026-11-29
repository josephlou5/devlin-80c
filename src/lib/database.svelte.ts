import { fetchDatabase } from "$lib/api";
import { browseState } from "$lib/navigation.svelte";
import type { FreezerDatabase } from "$lib/types";

class DatabaseStore {
  data = $state<FreezerDatabase | null>(null);
  isLoading = $state(false);
  errorMessage = $state<string | null>(null);
  private hasAttemptedLoad = false;

  async load(): Promise<void> {
    this.hasAttemptedLoad = true;
    this.isLoading = true;
    this.errorMessage = null;
    try {
      const next = await fetchDatabase();
      this.data = next;
      browseState.reconcile(next);
    } catch (error) {
      this.errorMessage =
        error instanceof Error
          ? error.message
          : String(error ?? "Unknown error");
    } finally {
      this.isLoading = false;
    }
  }

  ensureLoaded(): void {
    if (!this.hasAttemptedLoad && !this.isLoading) {
      void this.load();
    }
  }
}

export const db = new DatabaseStore();
