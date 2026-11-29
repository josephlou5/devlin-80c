import { isAppsScriptRuntime, persistDarkMode } from "$lib/api";

const DARK_MODE_STORAGE_KEY = "isDarkMode";

class ThemeStore {
  isDark = $state(false);

  constructor() {
    if (typeof document === "undefined") return;
    if (isAppsScriptRuntime()) {
      this.isDark = document.documentElement.classList.contains("dark");
    } else {
      this.isDark = readStoredDarkMode();
      applyDarkClass(this.isDark);
    }
  }

  toggle(): void {
    this.setDark(!this.isDark);
  }

  setDark(next: boolean): void {
    this.isDark = next;
    applyDarkClass(next);
    if (isAppsScriptRuntime()) {
      persistDarkMode(next);
    } else {
      writeStoredDarkMode(next);
    }
  }
}

function applyDarkClass(isDark: boolean): void {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", isDark);
}

function readStoredDarkMode(): boolean {
  try {
    return window.localStorage.getItem(DARK_MODE_STORAGE_KEY) === "true";
  } catch {
    // Ignore storage access errors in restricted third-party iframe contexts.
    return false;
  }
}

function writeStoredDarkMode(isDark: boolean): void {
  try {
    window.localStorage.setItem(DARK_MODE_STORAGE_KEY, String(isDark));
  } catch {
    // Ignore storage write errors in restricted third-party iframe contexts.
  }
}

export const theme = new ThemeStore();
