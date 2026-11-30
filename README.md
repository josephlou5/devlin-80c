# Freezer Inventory

This is a Svelte web UI + Google Apps Script project for managing lab freezer
inventories through a shared web interface backed by a Google Spreadsheet.

Written by Gemini 4 Neon.

## Documentation

- [Features overview](./docs/features.md): high-level walkthrough of browsing,
  search, editing, entity lifecycle, and spreadsheet integration.
- [Spreadsheet schema](./docs/schema.md): relational layout, ID conventions, and
  column specifications for the five `DB_*` sheets.

## Development

To query a real spreadsheet during local development without
`google.script.run`, create a gitignored `.env` file with the ID of a test
spreadsheet:

```dotenv
DEV_SPREADSHEET_ID=your_test_spreadsheet_id
```

The Vite dev server (`dev/sheetsPlugin.ts`) proxies `/__dev/database` to
Google's `gviz` JSON endpoint during `pnpm dev`. None of this dev middleware or
`.env` configuration is included in `build/index.html`.

- `pnpm dev`: start the local Vite dev server.
- `pnpm check`: type-check both the Svelte frontend and `appsScript/`.
- `pnpm lint`: check Prettier formatting and ESLint rules.
- `pnpm build`: build both the self-contained `build/index.html` (all JS, CSS,
  and imported assets inlined) and the compiled Apps Script file `build/Main.gs`
  (bundled from `appsScript/Main.ts`).

## Deployment (Google Apps Script `HtmlService`)

This app is served via Google Apps Script's `HtmlService` rather than a static
host so users keep their own Google Sheets permissions when reading and editing
a spreadsheet. Deployment is currently done manually by copying files into the
Apps Script editor (instead of using `clasp`):

1. Run `pnpm build`. This generates two files to copy into Apps Script:
   - `build/index.html`: the self-contained Svelte frontend (the extra files
     SvelteKit writes under `build/_app/` are unused and do not need to be
     copied).
   - `build/Main.gs`: the compiled Apps Script backend bundled from
     `appsScript/Main.ts` and its shared TypeScript parser.
2. Open the project in the Google Apps Script editor:
   - Copy `build/Main.gs` into `Main.gs`.
   - Copy `appsScript/appsscript.json` into `appsscript.json` (enable **Project
     Settings -> Show "appsscript.json" manifest file in editor** if it is
     hidden).
   - Create or update `index.html` and paste in the contents of
     `build/index.html`.
3. Create or update a **Web app** deployment (**Deploy -> New deployment** or
   **Manage deployments**):
   - Set **Execute as** to **User accessing the web app** (`USER_ACCESSING`) so
     every user accesses spreadsheets with their own Google Sheets permissions.
   - Set **Who has access** to **Anyone with a Google account** (`ANYONE`), or
     restrict it to your Google Workspace domain (`DOMAIN`).
4. Share the spreadsheet with users as **Editor** (you do not need to redeploy
   when sharing with more people):
   - If the spreadsheet is owned by a Google Workspace account (such as a
     university domain), other users on that Workspace domain may see
     `"Sorry, unable to open the file at this time"` when visiting the standard
     `https://script.google.com/macros/s/<deployment-id>/exec` URL. Share the
     domain-scoped URL instead:
     `https://script.google.com/a/macros/<domain>/s/<deployment-id>/exec` (where
     `<domain>` is the part after `@` in their Workspace email).
   - When a user is signed into multiple Google accounts in the same browser
     profile, only the default account (`/u/0`, which can be checked by visiting
     `gmail.com`) will be used with this app. If the spreadsheet was shared with
     a different account, have them use a dedicated browser profile or an
     Incognito window signed in only to that account.
