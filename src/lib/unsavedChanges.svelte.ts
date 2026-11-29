export interface UnsavedChangesPrompt {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
}

interface DirtyRegistration {
  isDirty: () => boolean;
  onDiscard?: () => void;
}

class UnsavedChangesGuard {
  pendingPrompt = $state<UnsavedChangesPrompt | null>(null);
  private registrations: DirtyRegistration[] = [];
  private skipNextNavigation = false;

  /**
   * Registers an active form/editor dirty check. Returns a cleanup function
   * that unregisters it when the component unmounts.
   */
  register(isDirty: () => boolean, onDiscard?: () => void): () => void {
    const entry: DirtyRegistration = { isDirty, onDiscard };
    this.registrations.push(entry);
    return () => {
      this.registrations = this.registrations.filter((item) => item !== entry);
    };
  }

  hasUnsavedChanges(): boolean {
    return this.registrations.some((entry) => entry.isDirty());
  }

  bypassNextNavigation(): void {
    this.skipNextNavigation = true;
  }

  consumeNavigationBypass(): boolean {
    if (!this.skipNextNavigation) return false;
    this.skipNextNavigation = false;
    return true;
  }

  /**
   * Runs `onProceed` immediately when there are no unsaved changes; otherwise
   * opens the custom confirmation dialog first.
   */
  confirmDiscard(onProceed: () => void): void {
    if (!this.hasUnsavedChanges()) {
      onProceed();
      return;
    }
    this.promptDiscard(onProceed);
  }

  promptDiscard(onProceed: () => void): void {
    this.pendingPrompt = {
      title: "Discard unsaved changes?",
      message:
        "You have unsaved changes that will be lost if you leave this view.",
      confirmLabel: "Discard changes",
      cancelLabel: "Keep editing",
      onConfirm: () => {
        this.pendingPrompt = null;
        for (const entry of [...this.registrations]) {
          entry.onDiscard?.();
        }
        onProceed();
      },
    };
  }

  cancelPrompt(): void {
    this.pendingPrompt = null;
  }
}

export const unsavedChanges = new UnsavedChangesGuard();
