import type {
  CreateEntityRequest,
  CreateEntityResponse,
  DeleteEntityRequest,
  DeleteEntityResponse,
  FreezerDatabase,
  UpdateEntityRequest,
  UpdateEntityResponse,
} from "$lib/types";

/**
 * Loads the full freezer database from the bound Google Spreadsheet via
 * `google.script.run`. During `vite dev`, queries the local Vite dev middleware
 * instead; Vite strips that branch out of production builds.
 */
export async function fetchDatabase(): Promise<FreezerDatabase> {
  if (import.meta.env.DEV) {
    const response = await fetch("/__dev/database");
    const payload = (await response.json()) as
      FreezerDatabase | { error?: string };
    if (!response.ok) {
      const errorMessage =
        "error" in payload && typeof payload.error === "string"
          ? payload.error
          : `Dev server returned HTTP ${response.status}.`;
      throw new Error(errorMessage);
    }
    return payload as FreezerDatabase;
  }

  return callAppsScript<FreezerDatabase>("getDatabase");
}

/**
 * Creates a new entity row in the bound Google Spreadsheet via
 * `google.script.run.createEntity(...)`. During `vite dev`, posts to the local
 * in-memory dev middleware instead.
 */
export async function createEntity(
  request: CreateEntityRequest
): Promise<CreateEntityResponse> {
  if (import.meta.env.DEV) {
    const response = await fetch("/__dev/entities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    const payload = (await response.json()) as
      CreateEntityResponse | { error?: string };
    if (
      response.status === 409 &&
      "ok" in payload &&
      payload.ok === false &&
      payload.reason === "duplicate_number"
    ) {
      return payload;
    }
    if (!response.ok) {
      const errorMessage =
        "error" in payload && typeof payload.error === "string"
          ? payload.error
          : `Dev server returned HTTP ${response.status}.`;
      throw new Error(errorMessage);
    }
    return payload as CreateEntityResponse;
  }

  return callAppsScript<CreateEntityResponse>("createEntity", request);
}

/**
 * Updates editable fields on an existing freezer or box row via
 * `google.script.run.updateEntity(...)`. During `vite dev`, sends a `PUT` to
 * the local in-memory dev middleware instead.
 */
export async function updateEntity(
  request: UpdateEntityRequest
): Promise<UpdateEntityResponse> {
  if (import.meta.env.DEV) {
    const response = await fetch("/__dev/entities", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    const payload = (await response.json()) as
      UpdateEntityResponse | { error?: string };
    if (!response.ok) {
      const errorMessage =
        "error" in payload && typeof payload.error === "string"
          ? payload.error
          : `Dev server returned HTTP ${response.status}.`;
      throw new Error(errorMessage);
    }
    return payload as UpdateEntityResponse;
  }

  return callAppsScript<UpdateEntityResponse>("updateEntity", request);
}

/**
 * Deletes an entity and its empty descendants via
 * `google.script.run.deleteEntity(...)`. During `vite dev`, sends a `DELETE`
 * to the local in-memory dev middleware instead.
 */
export async function deleteEntity(
  request: DeleteEntityRequest
): Promise<DeleteEntityResponse> {
  if (import.meta.env.DEV) {
    const response = await fetch("/__dev/entities", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    const payload = (await response.json()) as
      DeleteEntityResponse | { error?: string };
    if (!response.ok) {
      const errorMessage =
        "error" in payload && typeof payload.error === "string"
          ? payload.error
          : `Dev server returned HTTP ${response.status}.`;
      throw new Error(errorMessage);
    }
    return payload as DeleteEntityResponse;
  }

  return callAppsScript<DeleteEntityResponse>("deleteEntity", request);
}

/**
 * Returns whether `google.script.run` is available in the current runtime.
 */
export function isAppsScriptRuntime(): boolean {
  // Use `typeof` because bare `google?.script` throws a `ReferenceError`
  // outside Apps Script where `google` is undeclared.
  return (
    !import.meta.env.DEV &&
    typeof google !== "undefined" &&
    !!google.script?.run
  );
}

/**
 * Persists whether dark mode is enabled in Apps Script `UserProperties`
 * without blocking the UI. Ignored outside Apps Script.
 */
export function persistDarkMode(isDark: boolean): void {
  if (!isAppsScriptRuntime()) return;

  const runner = google.script.run.withFailureHandler(() => {}) as unknown as {
    setDarkMode: (nextDark: boolean) => void;
  };
  runner.setDarkMode(isDark);
}

function callAppsScript<T>(
  functionName: string,
  ...args: unknown[]
): Promise<T> {
  // Use `typeof` because bare `google?.script` throws a `ReferenceError`
  // outside Apps Script where `google` is undeclared.
  if (typeof google === "undefined" || !google.script?.run) {
    return Promise.reject(
      new Error(
        "google.script.run is unavailable. " +
          "Open this app via Google Apps Script."
      )
    );
  }

  return new Promise((resolve, reject) => {
    const runner = google.script.run
      .withSuccessHandler((result: unknown) => {
        if (!result || typeof result !== "object") {
          reject(
            new Error(
              `Apps Script returned an empty response for "${functionName}".`
            )
          );
          return;
        }
        resolve(result as T);
      })
      .withFailureHandler((error: Error) => {
        reject(error);
      }) as unknown as Record<string, (...fnArgs: unknown[]) => void>;

    runner[functionName](...args);
  });
}
