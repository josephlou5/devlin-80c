# Features Overview

Freezer Inventory is a web application for browsing, searching, and editing lab
freezer inventories stored in a Google Spreadsheet. It compiles into a
single-file SvelteKit bundle served through Google Apps Script (`HtmlService`)
and uses the bound spreadsheet as its relational database (see
[schema.md](./schema.md)).

## Hierarchical Browsing and Navigation

- **Five-level hierarchy**: Browse inventory across Freezers -> Shelves -> Racks
  -> Drawers -> Boxes, down to individual cells (`A1`-`I9`) in each box's 9x9
  grid.
- **Interactive breadcrumbs**: Every level displays a breadcrumb trail whose
  segments open dropdown menus for jumping directly to sibling entities or
  parent levels.
- **Deep-linked URLs**: Hash routes (`#/<entity-id>`, `#/<box-id>/<cell>`, and
  `#/search?...`) stay synchronized with Apps Script's `google.script.history`,
  supporting browser back/forward navigation and shareable links to specific
  boxes, cells, or filtered searches.

## Box View and Editing

- **Box details and 9x9 grid**: Each box page displays its metadata (name, ID,
  owner, alphabetically sorted category chips, and notes), whole-box `Override`
  content, and an interactive 9x9 grid (`A`-`I` rows by `1`-`9` columns) with
  row/column crosshair highlighting and filled-cell counts.
- **Category drill-down**: Clicking any category chip on a box page jumps to the
  Search view pre-filtered to boxes with that category.
- **Quick inline editing**: Both the `Override` block and any selected grid cell
  can be edited directly from the regular box view. Inline saves write only the
  modified column under a document lock, preventing accidental overwrites of
  concurrent edits to other cells or fields.
- **Full box edit mode**: `Edit Box` allows batch-editing box metadata, owner
  (with autocomplete from existing owners), categories (including creating new
  categories on the fly), `Override`, and all 81 grid cells in a single
  diff-batched spreadsheet update.

## Search and Filtering

- **Full-text search**: Searches across box IDs, names, owners, categories,
  notes, overrides, hierarchy path labels, and all 81 grid cells.
- **Composable filters**: Filter by freezer, one or more owners (including
  unassigned boxes), and one or more categories. Active queries and filters are
  encoded in the `#/search?...` URL.
- **Direct cell links**: Search result cards highlight matching grid cells and
  link directly to those cells in the box view.

## Entity Lifecycle (Create, Edit, Delete)

- **Entity creation at every level**: Add Freezers, Shelves, Racks, Drawers, or
  Boxes with user-chosen positive integer numbers. The form defaults to the
  lowest unused number (reusing gaps freed by deletions) and validates
  uniqueness both client-side and under a document lock on the server. Shelves,
  Racks, Drawers, and Boxes can also be created in batches via a Count field
  that automatically fills the lowest unused numbers from the chosen starting
  number (with a live preview of exact numbers and shared metadata when adding
  multiple boxes). When adding any container (Freezer, Shelf, Rack, or Drawer),
  optional descendant counts can automatically populate nested Shelves, Racks,
  Drawers, and empty Boxes in batched writes. If another user claims the same
  number concurrently, the rejection refreshes available numbers while keeping
  entered form values intact.
- **Freezer editing**: Rename freezers from either the Freezers overview or
  inside a freezer's Shelves view.
- **Safe cascading deletion**: Any entity from Freezer down to Box can be
  deleted behind a confirmation dialog summarizing any child entities that will
  also be removed. Deletion is only permitted when the box (or every descendant
  box of a container) has no `Override` text and no filled grid cells, enforced
  both in the UI and on the server.

## Safety, Preferences, and Spreadsheet Integration

- **Unsaved-changes protection**: Navigating away, refreshing, closing dirty
  dialogs, or switching cells while inline edits are unsaved prompts for
  confirmation before discarding work.
- **Per-user theme preference**: A dark mode toggle (defaulting to light mode)
  persists per accessing Google account in Apps Script `UserProperties` and is
  stamped onto the HTML in `doGet()` to prevent an initial theme flash.
- **Header menu and links**: A top-right menu houses manual data refresh, the
  dark/light mode toggle, a direct link to open the backing Google Spreadsheet
  in a new tab, and a link to the GitHub repository for reporting issues or
  feedback. The header title automatically reflects the backing spreadsheet's
  name.
- **Safe spreadsheet writes**: All mutations run as the accessing user
  (`USER_ACCESSING`) under `LockService.getDocumentLock()`, locating columns by
  header name while preserving Row 1 headers, Row 2 formulas, formula-generated
  `ID` columns, and any extra user-defined columns.
