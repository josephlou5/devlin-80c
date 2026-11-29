import type { FreezerDatabase } from "$lib/types";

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

  // Use `typeof` because bare `google?.script` throws a `ReferenceError`
  // outside Apps Script where `google` is undeclared.
  if (typeof google === "undefined" || !google.script?.run) {
    throw new Error(
      "google.script.run is unavailable. Open this app via Google Apps Script."
    );
  }

  return new Promise((resolve, reject) => {
    google.script.run
      .withSuccessHandler((result: unknown) => {
        if (!result || typeof result !== "object") {
          reject(new Error("Apps Script returned an empty database response."));
          return;
        }
        resolve(result as FreezerDatabase);
      })
      .withFailureHandler((error: Error) => {
        reject(error);
      })
      .getDatabase();
  });
}
