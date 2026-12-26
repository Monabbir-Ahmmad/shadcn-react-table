# Changelog

The version applies to the registry block: `/r/data-table.json` carries it
in `meta.version`. After installing, record the version you received —
see the [updating guide](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/updating).
Changes waiting for a release are in [`.changeset/`](../../.changeset), and
move here when the next version is cut.

## 1.7.0

### Minor Changes

- **Changed:** Large tables do much less work, because body rows are drawn again only for what they show. **This can break a table you have.** A custom `cell`, `renderRowActions`, `renderDetailPanel` or `slotProps` function for rows can keep showing an old value of these:

  - **Table state** (`isFullscreen`, `showColumnFilters`, `showGlobalFilter`, `showAdvancedFilterPanel`): draw it inside `<table.Subscribe selector={(state) => state.isFullscreen}>`. In a `cell`, render a component that takes the table from `useDataTableInstance()` and subscribes there. For a `slotProps` function, keep the value in your own state (`state: { isFullscreen }` with `onIsFullscreenChange`) and use it in a function written inline in the `useDataTable` call.
  - **Options** (`isLoading`, `isSaving`, `isFetchingNextPage`), such as a button that is turned off while `isSaving`: pass the value through the table's `meta` option and read it from `table.options.meta`. Except in a `cell`, since `columns` must stay the same array, a function written inline in the `useDataTable` call can also use your own value (`disabled={isSaving}`, not `table.dataTable.isSaving`). A new function in `meta` redraws nothing: if a cell calls one while it draws, put the value its result depends on in `meta` too.

  [Functions that read the table state](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/slot-props#functions-that-read-the-table-state) has examples, and says what works with React Compiler. In return, opening the filter row, the search box or full screen, loading and saving no longer redraw the rows, scrolling a virtualized table no longer redraws its open detail panels, and expanding a row usually redraws only that row and the ones it moves.
- **New:** The types `CellRenderProps`, `DataTableHeaderGroup`, `DataTableProps`, `CreateDisplayMode`, `PaginationDisplayMode` and `ColumnFilterDisplayMode` are exported, and `useDataTableDropZone(id, label)` takes an optional name that screen readers use for the drop zone.

### Patch Changes

- **Changed:** Behavior to check when you upgrade:

  - With `manualFiltering`, text, autocomplete and number column filters wait for a pause of 300 ms in typing before `onColumnFiltersChange` is called, as the search box does.
  - Equals and Not equals on a `range` or `range-slider` column compare numbers, so `10.0` finds 10. In the modes that compare with one number, a `range-slider` shows a number box. A thumb at the end of the slider sets no limit, and the filter value has `""` for that side (with `manualFiltering` or your own filter function, it still has two numbers).
  - On a `date-range` column, the modes that compare with one date (Equals, Not equals, Before, After) pick one date, so the filter value is a single `Date` there instead of a pair.
  - A column with its own `filterFn` no longer shows a filter mode menu, which had no effect there, except with `manualFiltering`.
  - Some accessible names changed, which tests may look up: "Filter by Price (Min)" for "Min", the value of a click-to-copy cell before the copy action, and "Collapse all" when a click would close the rows.
  - Going straight from one cell editor to another calls `onEditingCellChange` once, with the new cell, without a `null` in between.
  - With `editDisplayMode: "table"`, a saved text is shown until new data arrives for its row. If your app fetches again before a save has reached `data`, the old value shows until then.
  - After an infinite-scroll load that left `data` unchanged, such as a failed one, `onLoadMore` waits until the user scrolls away and back, or `data` or `hasNextPage` changes. It is called at most 10 times in a row without new rows, so memoize a `data` array that you build from pages.
  - A `size` or `minSize` on a column group no longer widens the columns under it: size those columns instead. A group with only some of its columns pinned shows its title, menu and footer once on each side of the pinned edge.
  - `scrollToIndex` on the row virtualizer shows the whole row, below a sticky header and above a sticky footer. The table fills in `scrollMargin`, `scrollPaddingStart` and `scrollPaddingEnd` (your own values still win), and the `start` and `end` of virtual items count the header.
  - Turning row ordering or dragging on for the first time in a table that is already shown mounts its rows again, so state inside your own cells starts over.
  - A `DataTableConfigProvider` inside another one adds to the outer one's settings, where it used to reset the language and the icons.
  - `renderTopToolbar` and `renderCaption` no longer run each time a virtualized table scrolls. For a caption that shows the rows in view, keep them in your own state, set from `rowVirtualizerOptions.onChange`.
- **Fixed:** Column filters:

  - The `equals` and `notEquals` modes of date filters compare whole days. Before, `equals`, the default of a date column, only matched cells at exactly midnight. Empty and Not empty on a `date-range` column, or a date filter restored from JSON, no longer crash the table.
  - Typing no longer loses keystrokes when the filter state is stored late, as in a router.
  - Changing a filter mode from outside filters the rows again, clearing a filter in the Empty mode brings its field back, and picking the mode that is already ticked keeps the value.
  - `select` and `multi-select` filters keep a picked value in the list when no row has it, match cells that hold a list, and sort numbers as numbers. A `multi-select` finds options by their label.
  - A column with a nested key (`address.zip`) or an `accessorFn` uses its `meta.filterVariant` and `meta.filterMode`, and `defaultColumn.meta` counts too.
  - The advanced filter tests child rows, ignores unfinished rules, and compares dates and times as the column filters do. Rules added next to restored ones no longer share an id.
  - The filter button and the filter row show when every column is in a header group.
  - `enableFilters` can be turned off and on again.
- **Fixed:** Column groups, widths and pinned columns:

  - Columns pinned to the same side no longer overlap when their content is wider than their `size`.
  - The columns in a header group keep their own sizes, and a group no longer widens a narrow column under it.
  - The resize handle of a group works from the keyboard, and leaves alone hidden columns and those with `enableResizing: false`. A click or a right-click on a resize handle no longer changes a size.
  - Fitted columns are as wide as their values need, their footer included. `defaultColumn.minSize` counts.
  - The footer shows when only a column group has one, and leaves no empty row when its column is hidden.
  - A `rangeExtractor` in `columnVirtualizerOptions` keeps the pinned columns, and pinned rows make room for a sticky header or footer that shows up later.
- **Fixed:** The docs now say what the table does: which props the parts in the composition guide take, how to place `DataTablePagination` yourself (`positionPagination: "none"`, not the `"custom"` display mode), which state the toolbar's render options follow, that auto-sizing measures the current page, and that `renderRowActions` adds to the built-in row actions.
- **Fixed:** Drag and drop:

  - Dragging a column no longer shifts the pinned ones, and one dropped on a pinned column stays where it was. A column that `columnOrder` does not name can be moved.
  - With `positionToolbarDropZone: "both"`, each group zone takes a drop. The up and down arrow keys move a column onto a group zone, and one with `enableGrouping: false` is not grouped by a drop.
  - With a drag handle, a row released over nothing is no longer dropped on another table or drop zone, and a group header row is not a drop target.
  - Columns and rows can be dragged when a row and a column have the same id.
  - With `rowDragMode: "row"`, pressing in a rich-text box no longer drags the row, and the selection banner no longer throws the table down the page.
  - Nothing slides during a drag with `enableAnimations: false` or reduced motion.
- **Fixed:** Editing and creating rows:

  - A number editor keeps what you type: `1.05` was saved as `15`, and `-0.5` lost its minus sign.
  - With `editDisplayMode: "table"`, cells show new data after a refresh, and leaving a field no longer writes the old value over it or saves again what Enter has just saved.
  - A late `exit()` closes only the form it was made for, and Save is off while `isSaving` is true.
  - A `select` cell editor can be left without saving. Clicking another cell or a button while an editor is open now works at the first click.
  - The inline create row lines up with pinned columns, shows without `enableEditing`, and takes Enter and Escape. A hidden column's `validate` no longer turns Save off there or in an inline row edit.
  - A `validate` that returns an empty string counts as no error.
  - Enter and Escape that belong to an input method (Japanese, Chinese, Korean…) no longer save or cancel.
- **Changed:** More speed in large tables:

  - Filtering and searching are faster, and an `autocomplete` filter suggests up to 100 values at a time (typing finds the others).
  - Rows are set up for drag and drop only when they can be dragged, so tables show faster and dragging a column no longer draws every row. Dragging rows between the tables of a `DataTableDndProvider` no longer draws the tables again.
  - `table.autoSizeAllColumns()` no longer blocks the page in long tables with spanned cells, and calls `onColumnSizingChange` once.
  - Inline `renderRowActions` and `renderRowActionMenuItems` functions no longer rebuild the row controls on each render, which closed an open menu and dropped the focus.
  - A controlled `expanded` or `rowPinning` state that is a new object on every render no longer measures all rows each time.
- **Fixed:** Global search:

  - The search box stays closed when it is closed while it holds a search.
  - The fuzzy search no longer finds blank cells for "null" or "undefined".
  - Matches are marked only in the columns that are searched, and a mark no longer makes its value wider.
  - `enableGlobalFilterRankedResults` ranks a row by its best matching column.
  - A search set from outside while the box is closed no longer logs a React error.
- **Fixed:** Keyboard and focus:

  - Full screen holds the focus like a dialog and gives it back when it closes. Escape that closes a popup or cancels a drag no longer leaves full screen as well.
  - Closing the advanced filter, edit or create dialog gives the focus back to the button that opened it.
  - Arrow keys pressed with Alt, Ctrl or Cmd go to the browser, and the keys in a rich-text editor in a cell move its caret.
  - With Base UI components, or in a `<form>`, the grid is one Tab stop again and Enter toggles a row's checkbox.
  - Ctrl+C on a cell also copies on a page served over http, or when the browser denies the clipboard.
  - In `"pages"` pagination, the focus stays on a page button at the first and last page.
- **Fixed:** Parts of the table in your own layout (inside `DataTableProvider`), and toolbars that you draw yourself:

  - `DataTablePagination`, `DataTableGlobalFilter`, `DataTableAlertBanner`, `DataTableToolbar` and all the other parts follow the table state by themselves. They kept what they first drew: the page range stayed on the first page, and the search box did not open.
  - They, and `<DataTable>`, also follow new data and options when their table comes from `useDataTableInstance()`. A footer could keep showing "0–0 of 0" after the rows had loaded.
  - A `DataTableDropToGroupZone` that you place takes a dragged column. The `<DataTable>` of the same table has to be on the page.
  - `DataTableBottomToolbar` can be placed next to `<DataTable>`: `enableBottomToolbar: false` now turns off only the table's own.
  - `renderTopToolbar` and `renderCaption` follow the row selection.
  - The toolbars, `renderTopToolbar`, `renderCaption` and these parts (not the edit dialog) are not drawn again when only `editingCell`, `editingRowId` or `rowDraft` changes: show those inside `table.Subscribe`.
  - A banner, group zone, filter dialog or pagination that you place can show twice, since `<DataTable>` can draw its own. The [composition guide](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/composition#your-own-layout) says how to turn that off.
- **Fixed:** Pagination:

  - With controlled `pagination`, a filter that leaves fewer pages goes to the first page, and calls `onPaginationChange` once.
  - With an unknown number of pages (`pageCount: -1`), "Go to last page" is disabled, and the page range no longer reads "11–10 of 10".
  - The rows-per-page menu lists a page size that is not in `pageSizeOptions`.
- **Fixed:** Selection, row numbers and expanded or grouped rows:

  - The selection banner counts right with server pagination, trees, groups and filters, and stays on pages without selected rows. **Clear selection** clears everything.
  - Shift-clicking a range selects the rows under collapsed parents, and skips rows that cannot be selected. A row shows a selection that was made while the table was still mounting, such as in a layout effect.
  - Rows follow a changed answer of `enableRowSelection` or `enableEditing`, and cells follow a changed value in `table.options.meta`.
  - A pinned row from another page shows its own number.
  - With `enableGrouping` off, a leftover `grouping` state no longer empties the column's cells.
  - A click in a dialog or menu that a cell opens no longer calls `onRowClick` or `onCellClick`.
- **Fixed:** Screen readers and translations:

  - Dragging announces names, not internal ids. The operator picker of the advanced filter and the right-click menu of a cell have names.
  - The labels of a column with several aggregations ("Sum", "Mean"…) are translated in every bundled language. Czech and Slovak no longer list two filter modes under one name.
  - Nine localization keys that the table never shows are optional and deprecated: `sortedAscending`, `sortedDescending`, `groupedBy`, `expand`, `collapse`, `toggleColumnVisibility`, `delete`, `create` and `required`.
- **Fixed:** The table works in more projects:

  - In an app that builds with React Compiler, rows, editors and the search box no longer keep showing old state.
  - It compiles in Vite apps again (`tsc -b` failed with TS1294).
  - With Base UI components, `DataTableFacetFilter` no longer crashes, a partly selected group shows as partly checked, and a press outside the edit dialog keeps unsaved changes.
- **Fixed:** State and options:

  - An `undefined` value in `state` or `initialState`, or an `undefined` handler, means "not given". It crashed the table, froze that part of it or switched sorting off.
  - Two updates of the same controlled state in one event no longer lose the first one.
  - An `undefined` icon or label in `DataTableConfigProvider` keeps the default.
  - Functions in the `meta` of `displayColumnDefOptions` and `defaultDisplayColumn` see the latest state.
  - `defaultColumn.cell`, and the custom cell of a column with a nested key, are kept while a search is highlighted.

## 1.6.1

### Patch Changes

- **Fixed:** A detail panel no longer gets the table's edge padding on both sides of its cell, on top of its own. Its cell is marked `data-slot="data-table-detail-cell"`, and a padding class passed through `slotProps.detailPanel` now applies.

## 1.6.0

### Minor Changes

- **New:** With `rowDragMode: "row"`, the row under the pointer is highlighted while a row is dragged over it, and `canDropRow` can refuse a drop target: a refused drop does not call `onRowOrderChange` but `onRowDropRefused` (new, with the ids of the two rows, to tell the user why nothing moved), a screen reader hears that the row cannot be dropped there (new localization key `dragOverRefused`, required in a `DataTableLocalization` you write in full), and the drop is announced as cancelled.
- **Changed:** In both drag modes, a table whose rows can be dragged out (`enableRowDragging`) but not reordered now calls `onRowDropRefused` when a row is dropped on another row of its own table (it used to do nothing), and a screen reader hears that the row cannot be dropped there. A row dropped on its own table's drop target, where nothing changes, is announced as cancelled, and inside a `DataTableDndProvider` nothing is announced while a row is over its own table's drop target (it used to read the raw id).
- **New:** `enableRowOrdering` also takes a function that decides which rows can be dragged, like `enableRowSelection`. A row it refuses has no drag handle and cannot be dragged, but other rows can still be dropped on it.
- **New:** Rows can be dragged by the row itself (`rowDragMode: "row"`) instead of a handle column. The drag starts with the mouse, a press and hold on a touch screen, or a plain Space on a cell, and `onRowOrderChange` reports the row it was dropped onto. A screen reader hears its own instructions in this mode, on the cells of each draggable row (new localization key `dragInstructionsRow`, required in a full `DataTableLocalization`, so a translation you wrote as one needs it: Enter does not pick a row up).
- **New:** A tree can put each row's chevron inside the first column (`positionExpandColumn: "inline"`), with the expand-all button before that column's title, and draw a guide line per level (`enableTreeGuides`). With the chevron inside the first column, the Right and Left arrow keys open and close a tree row from that column's cell (from the cell itself or its chevron; from another control of the cell they move the focus). The room of the expand-all button follows the first column of the tree when the column order, the visibility or the grouping change, with the column resizing on or off.

### Patch Changes

- **Fixed:** Inline `onRowOrderChange`, `onRowDragEnd` and `onRowDropRefused` callbacks no longer make every row draw again on each render.
- **Fixed:** the "Rows per page" list now opens beside its trigger and flips to the side that has room, so it is no longer cut off or laid over the trigger when the pagination sits at the bottom of the viewport.
- **Fixed:** A row picked up with the keyboard moves from row to row with the up and down arrows. It no longer jumps to a column header or a group drop zone far away, and it no longer slides sideways when the row is as high as its preview.
- **Fixed:** the other select lists of the table (a column's select filter, a cell's select editor, the selects of the advanced filter panel) now open beside their trigger and flip to the side that has room, like the "Rows per page" list. Near the bottom of the viewport a list no longer covers its trigger or gets cut off.
- **Fixed:** Auto-sizing the first column of a tree counts the indentation of each row, so deep names are no longer cut. The 400px cap applies to each name before its indentation, so a deep row with a short name no longer widens a column held back by a long name.
- **Fixed:** Rows show or hide their chevron when `getRowCanExpand` changes its answer, instead of keeping the one they had. Only the rows whose answer changes draw again, so an inline `getRowCanExpand` is fine.

## 1.5.0

### Minor Changes

- **New:** A cell that a column's `spanColumns` makes span several columns is drawn as one cell, and the arrow keys treat it as one stop. Before, the table ignored the span and drew every cell on its own.

### Patch Changes

- **Fixed:** With keyboard navigation on, the row actions menu and the row drag handle could not be used from the keyboard, and only the first control of a cell could be reached. Enter or F2 on a cell that holds a menu button, a drag handle or several controls now moves focus onto the first control, where its own keys work (Enter opens the menu, Space picks the row up). Tab and Shift + Tab move between the controls of the cell, and Escape goes back to the cell. A cell with a single plain control (a checkbox, a link, an edit button) is still activated straight from the cell. Enter no longer presses the first of several buttons, such as a Delete button. A key that a control handles itself, and the arrow keys of a row being dragged, no longer move the grid.
- **Fixed:** Infinite scroll asked for two chunks each time the bottom came near: the second one right after the first landed, although the new rows had pushed the bottom far out of reach. The table now checks where the bottom is after the new rows are laid out, so it asks again only when a chunk was too short to fill the view. `onLoadMore` no longer has to be a stable function.

## 1.4.1

### Patch Changes

- **Fixed:** The first and last column sit as far from the table's edge as the toolbars' content, by the density's toolbar padding, instead of a cell's 8px.
- **Fixed:** With rows grouped, the pagination's "start–end of total" counts records only: a group's heading row no longer counts as a row.

## 1.4.0

### Minor Changes

- **Changed:** `useDataTable` returns a new `table` object on every render, over the same table underneath, so a component compiled by React Compiler now shows new data and options instead of keeping the old rows on screen. An effect or memo that lists `table` as a dependency now runs on every render: depend on the values it reads instead. Don't spread `table`, since its fields are read through the prototype. A row drop's `table` and `over.table` are still the `table` your latest render got.

### Patch Changes

- **Fixed:** Infinite scroll now calls `onLoadMore` when the rows arrive after the first render, as with `useInfiniteQuery`, and when they come back after a search, a filter or a new query showed no row.

## 1.3.1

### Patch Changes

- **Fixed:** Click-to-copy cells no longer log a "Tooltip is changing from uncontrolled to controlled" warning when you copy a value.
- **Changed:** The top and bottom toolbars have a bit more padding, and it now follows the density: tighter when compact, roomier when spacious. The "drag a column here to group by it" box sits evenly between the toolbar and the table at every density.

## 1.3.0

### Minor Changes

- **Changed:** Row selection now uses your installed shadcn `Checkbox`, so it looks and animates exactly like the other checkboxes in your app (the table's own drawn-in tick is gone). Single-row selection (`enableMultiRowSelection: false`) shows checkboxes too instead of radio buttons: checking a row unchecks the one before it. If you query the row controls by role, use `checkbox` instead of `radio`.
- **Changed:** The whole table — top toolbar, table and pagination/bottom toolbar — now sits inside your app's own shadcn `Card`, so its corners, border, shadow and background match the rest of your app. The toolbars are padded inside the card with a line between them and the table, and the selection banner is a full-width strip. In full screen the card fills the screen edge to edge, and the table scrolls between the toolbars. `card` is now a registry dependency (`shadcn add` installs it in your style if you don't have it). To drop the frame, pass `slotProps.root: { className: "rounded-none bg-transparent shadow-none ring-0" }`.

### Patch Changes

- **Fixed:** In the edit dialog, each label is now tied to its field (clicking a label focuses the field), and a click outside the dialog no longer throws away changes you've made — Cancel and Escape still close it. With nothing changed, an outside click closes it as before.
- **Fixed:** A grouped row's selection checkbox now shows its rows' selection: partly checked when some of them are selected and checked when all are (it showed unchecked).
- **Fixed:** A custom `cell` on the grouped column now gets `renderedCellValue` in its group rows too, so a cell like `<Badge>{renderedCellValue}</Badge>` shows the group's value there instead of an empty badge.
- **Fixed:** Keyboard focus no longer drops to the page when the control you used goes away or turns off: clearing a column filter keeps focus in the filter, "Clear selection" moves it to the select-all checkbox, "Hide column" moves it to the next column's menu button, and paging onto the first or last page moves it to the nearest page button that still works.
- **Changed:** The table no longer forces its own look over your shadcn styles. Column headers take your `TableHead` typography instead of small uppercase muted text; the search box, filter inputs, edit fields and badges keep your input and badge styling; the selection checkbox matches the stock shadcn checkbox size, corners and border; and a selected row uses shadcn's `muted` row color (a shade deeper on hover) instead of a strong primary tint. The selected row's accent bar now sits on the outer edge in right-to-left tables too.
- **Fixed:** The loading/saving progress bar now stays at the top of the visible area when the rows are scrolled (it scrolled out of view with the first row).
- **Fixed:** In row edit mode, Enter now saves the row and Escape cancels it (both did nothing), and the row's Save button is disabled while a field fails validation, as in the edit dialog. Enter also saves the edit dialog. The keyboard focus outline on a body cell is now drawn inside the cell, so the cells around it no longer cover it. A sortable column's header is now named by its label for screen readers, with the sort action as its description, instead of "Sort by … ascending" or "Clear sort". The line between a sticky header or footer and the body now stays in place while the rows scroll under it.
- **Changed:** Every control in the table is now your installed shadcn component at one of its own sizes and variants, with no look of the table's own on top. Toolbar buttons use `size="icon"` (the same height as the search box), header and row buttons `size="icon-xs"`, and pagination `size="icon-sm"`; an active toggle, filter or pinned row shows as the `secondary` variant instead of a custom color. Filter fields, edit fields and the advanced filter's fields keep your input and select height. The expand, expand-all, group-row, row-pin and filter-mode buttons are now shadcn `Button`s (the expand buttons were 16px tap targets). Header rows, the empty-state row and the create row no longer turn off or replace your `TableRow` hover and colors.
- **Fixed:** With keyboard navigation on, the table body is now a single Tab stop as documented: the checkboxes, buttons and links in its cells are reached with the arrow keys and Enter/F2 instead of one Tab each. A row being edited still lets Tab move between its fields and Save/Cancel.

## 1.2.0

### Minor Changes

- **New:** `DataTableFacetFilter`, a toolbar filter button — single or multi choice, dashed while empty, naming the pick in a badge — that reads and writes the table's `columnFilters` by id, so a filter needs no visible column (a derived bucket, "raised by me"). Options default to the column's `meta.filterSelectOptions`; per-option `counts` and a controlled `value` / `onValueChange` mode are optional. `DataTableResetFilters` clears every column filter and renders nothing while none is set. Two new localization strings, `facetFilterAny` and `resetFilters`, in every bundled locale.

## 1.1.2

### Patch Changes

- **Fixed:** a group row's cells in columns with nothing to aggregate stay empty (or show the column's `renderAggregatedCell`), instead of repeating the values of the group's first row.

## 1.1.1

### Patch Changes

- **Fixed:** rows that appear while none leave (grouping turned on, a filter or search cleared) fade in with the other rows' glide, instead of after a delay that left blank gaps.

## 1.1.0

### Minor Changes

- **New:** `positionToolbarAlertBanner: "head-overlay"` shows the selection banner over the header row (as in Material React Table), so selecting rows doesn't move the table.
- **New:** `createDataTableColumnHelper<TData>()`, TanStack's column helper with the table's features filled in: `accessor` infers each column's value type, and `meta` takes the table's column options.
- **New:** `layoutMode` (`"semantic"`, `"grid"`, `"grid-no-grow"`) and per-column `meta.grow`: in grid mode columns keep their size and the spare width goes to the growing columns, by weight (as in Material React Table).
- **New:** rows can be dragged (`enableRowOrdering`, `enableRowDragging`) with row virtualization on: the dragged row stays rendered while it is dragged past the rendered window.

### Patch Changes

- **Changed:** on phone-sized screens the rows-per-page control is the native picker, easier to use by touch than a popover.

## 1.0.0

The first stable release. The API below is what 1.x keeps; see the
[updating guide](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/updating)
for every rename.

### Breaking changes

- **Changed (breaking):** the table's methods are on `table`
  (`table.setDensity`, `table.beginRowEdit`, `table.autoSizeColumn`…), its UI
  state is in `table.getState()`, and its resolved options and refs are on
  `table.dataTable` (type `DataTableOptionsResolved`). `table.tableInstance`
  and the `DataTableConfig` type are gone.
- **Changed (breaking):** UI state is set and controlled only through
  `initialState` / `state` (with the `on…Change` callbacks). Removed:
  `density`, `isFullscreen`, `showColumnFilters`, `advancedFilter`,
  `globalFilterMode`, `defaultDensity`, `defaultShowColumnFilters`,
  `defaultGlobalFilterMode`, `defaultAdvancedFilter`.
- **Changed (breaking):** renamed `onEditCellSave` → `onEditingCellSave`,
  `onSaveRow` → `onEditingRowSave`, `onCreateRow` → `onCreatingRowSave`,
  `renderToolbarActions` → `renderTopToolbarCustomActions`.
- **Changed (breaking):** column `meta` renamed `variant` → `filterVariant`,
  `options` → `filterSelectOptions`, `disableHighlight: true` →
  `enableFilterMatchHighlighting: false`, `disableColumnActions: true` →
  `enableColumnActions: false`.
- **Changed (breaking):** `pageSizeOptions` is a `useDataTable` option, no
  longer a `<DataTable>` prop.
- **Changed (breaking):** `renderColumnActionsMenuItems`,
  `renderRowActionMenuItems` and `renderCellActionMenuItems` receive
  `internalMenuItems` and `closeMenu`, and their return value is the whole
  menu: include `internalMenuItems` to keep the built-in items. The column
  menu no longer appends your items after a separator, and with a row menu the
  row's Edit action moves into it.
- **Changed (breaking):** `<DataTable surfaceClassName>` is replaced by
  `slotProps: { surface: { className } }`.
- **Removed:** the deprecated localization keys `advancedFiltersMatchLabel`
  and `advancedFiltersOf`.
- **Breaking — TanStack Table v9:** the engine now runs on
  `@tanstack/react-table` v9 (native `useTable` with every built-in feature,
  row model, and sort/filter/aggregation function registered, so behaviour
  matches 0.4.x). Re-add the block to pick up the new dependencies. See the
  [upgrade guide](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/updating).
- **Removed options:** `getCoreRowModel` and the other `get*RowModel` options;
  the table wires every row model itself.
- **Instance APIs follow TanStack v9:** `column.pin("start" | "end")`,
  `column.getIsPinned()` returns `"start" | "end"`, and
  `getPrePaginationRowModel()` is now `getPrePaginatedRowModel()` and
  `getPaginationRowModel()` is now `getPaginatedRowModel()`. `getLeft*` /
  `getRight*` are `getStart*` / `getEnd*` (leaf columns, visible cells, header
  groups, total size), and `column.getStart("left")` / `column.getAfter("right")`
  take `"start"` / `"end"`. Custom aggregation functions use
  `constructAggregationFn({ aggregate })`.
- **Renamed options reach you too:** the column option `sortingFn` is now
  `sortFn`, and `state.columnSizingInfo`, `initialState.columnSizingInfo` and
  `onColumnSizingInfoChange` are now `columnResizing` and
  `onColumnResizingChange`.
- **Renamed:** the `sortingFns` option is now `sortFns` (TanStack v9's name);
  `filterFns` and `aggregationFns` keep their names. Functions can also go
  inline on the column (`filterFn`, `sortFn`, `aggregationFn`); type inline
  filter functions with the exported `DataTableFilterFn<TData>`.
- **Row type must satisfy `RowData`:** TanStack v9 requires
  `Record<string, any> | Array<any>`, so `unknown` is no longer accepted.
  `DataTableInstance<unknown>` and `useDataTable<unknown>` need a concrete row
  type; `DataTableInstance` with no type argument now defaults to `RowData`.
- **`table.options`** is now the options object the table was created with on
  each render (TanStack v9's React adapter behaviour), not TanStack's
  internally merged options with feature defaults.
- **Type registration:** the block's types register a small TanStack feature
  (`dataTableInstanceFeature`) through TanStack's `Plugins` /
  `Table_FeatureMap` interfaces, scoped to tables built with the block's
  feature set. Other TanStack tables in your app are unaffected, except ones
  typed `Table<any, …>`.
- **Changed (breaking):** the component that calls `useDataTable` no longer
  re-renders when the table's state changes; `<DataTable>` subscribes to what
  it shows. Code that reads the state during that component's render (a
  "3 selected" label) needs `stateSelector: (state) => state.rowSelection`, or
  `table.Subscribe` around the part that shows it. Event handlers, effects and
  the table's render props are unaffected.

### New

- **New:** a custom `cell` renderer gets `renderedCellValue`: the cell's
  value with its matches to the global search or a column filter marked (as
  in Material React Table), so custom cells keep the match highlighting.
- **New:** drag rows between tables and onto drop zones:
  `DataTableDndProvider`, `enableRowDragging`, `onRowDragEnd({ row, table,
  over })` and `useDataTableDropZone(id)`, with keyboard support, a floating
  preview and a `data-drop-target` attribute on the hovered table.
- **New:** columns resize from the keyboard: the resize handle is a focusable
  separator (arrow keys ±10px, Shift ±50px, Home/End to the limits, Enter to
  fit) that reports its width to screen readers.
- **New:** a column with several aggregations (`aggregationFn: ["sum",
  "mean"]`) shows each labelled, formatted result in grouped rows; labels come
  from the new optional `localization.aggregationFns`.
- **New:** when filters or the search hide every row, the empty table says
  "No results found" (new localization key `noResultsFound`, in every locale)
  instead of "No records to display".
- **New:** the global search box's open state is table state,
  `showGlobalFilter` (`initialState`, `state`, `onShowGlobalFilterChange`,
  `table.setShowGlobalFilter`).
- **New `slotProps` option:** extra props (classes, styles, `data-*`,
  handlers, refs) for every part of the table — surface, rows, cells,
  toolbars, search box, edit fields, dialog, checkboxes — as objects or
  functions of the part's context. Columns can target their own cells with
  `meta.slotProps`. Props merge with the table's own instead of replacing them.
- **New:** `enableTableHead` / `enableTableFooter` hide the header or footer
  rows, `enableExpandAll` hides the expand-all toggle, and column
  `meta.visibleInShowHideMenu: false` leaves a column out of the show / hide
  menu.
- **New editing options:** `onEditingRowCancel` / `onCreatingRowCancel`,
  `renderEditRowDialogContent` / `renderCreateRowDialogContent` (with
  `internalEditComponents`, `save`, `cancel`), `positionCreatingRow`
  (`"top"`, `"bottom"` or a row index), and
  column `editSelectOptions` as a per-row function.
- **New filter variants:** `autocomplete` (text with suggestions),
  `datetime` / `datetime-range` (compared to the minute) and `time` /
  `time-range` (compared by time of day), also in the advanced filter panel.
- **New:** shift-click range selection (`enableBatchRowSelection`, on by
  default); single-row selection (`enableMultiRowSelection: false`) shows
  radio buttons.
- **New:** composition — `useDataTableInstance()` reads the table from
  anywhere inside it, `DataTableProvider` wraps your own layout, and the
  toolbar, pagination, search, view-options, filter and menu parts are
  exported. `DataTableSlots` and `SlotProp` types are exported too.
- **New:** `displayColumnDefOptions` (by column id, e.g. `"cn-select"`) and
  `defaultDisplayColumn` override the columns the table adds itself. New
  `DisplayColumnId` type.
- **New:** `enableCellActions` turns on a built-in cell menu (Copy, Edit), and
  `enableClickToCopy` (table and column) also takes `"context-menu"` or a
  per-cell function. New `copy` icon slot.
- **New:** `enableEditing` (table option and column `meta`) takes a
  `(row) => boolean` function to allow editing row by row;
  `table.dataTable.getCanEditRow(row)` reads the table-level answer.
- **New custom functions:** `filterFns`, `sortFns` and `aggregationFns`
  options register your own functions by name. Columns use them with
  `filterFn` / `sortFn` / `aggregationFn: "name"`; custom filter functions can
  also be a column's `meta.filterMode` and appear in the mode menus when listed
  in `columnFilterModeOptions` (column or new table-wide option) or the new
  `globalFilterModeOptions`. `FilterMode` / `GlobalFilterMode` accept any name.
- **New `DataTableColumnDef<TData>` type** (plus `DataTableRow`,
  `DataTableColumn`, `DataTableCell`, `DataTableHeader`, `DataTableState`,
  `DataTableColumnPinningState`, `DataTableFeatures`). Type your columns with
  `DataTableColumnDef` instead of TanStack's `ColumnDef`, which now needs a
  feature-set parameter.
- **Added:** `stateSelector` option: re-render the component holding the table
  when the selected part of the state changes.
- **Added:** the table's UI state is TanStack table state: `density`,
  `isFullscreen`, `showColumnFilters`, `columnFilterModes`,
  `globalFilterMode`, `advancedFilter`, `showAdvancedFilterPanel`,
  `editingCell`, `editingRowId`, `isCreating`, `rowDraft` and `direction` are
  in `table.getState()`, take `initialState` and controlled `state`, and reset
  with `table.reset()`. New callbacks `onColumnFilterModesChange`,
  `onShowAdvancedFilterPanelChange`, `onEditingCellChange`,
  `onEditingRowIdChange`, `onIsCreatingChange` and `onRowDraftChange`.
- **Added:** 37 locales (38 languages with English), each its own registry
  item: `data-table-locale-<lang>`. Translations are adapted from Material
  React Table; lines marked "needs review" await a native speaker.
- **Added:** localization keys `language`, `true`, `false`, `dragStart`,
  `dragOver`, `dragEnd`, `dragCancel`, `dragInstructions`, `dragRowLabel`.
- **Added:** column reordering works with column virtualization.
- **Added:** right-to-left layouts. The table follows `dir="rtl"` on itself or
  an ancestor: columns, pinned columns, resizing, chevrons, arrow keys and
  column virtualization all mirror. See the Right-to-left guide.
- **Added:** with keyboard navigation on (the default) the table is an ARIA
  grid: `role="grid"`, `aria-rowcount` / `aria-colcount`, `aria-rowindex` on
  rows, `aria-colindex` on cells and `aria-selected` on selectable rows. Tests
  that query `getByRole("table")` need `getByRole("grid")`.
- **Added:** cell commands: Enter or F2 activates the focused cell's control
  (opens its editor), PageUp / PageDown move a screen of rows, Ctrl+C / Cmd+C
  copies the cell's text.
- **Added:** focus stays in the table when the focused element goes away: an
  inline editor closing, save / cancel buttons disappearing, or a deleted row.
- **Added:** full screen is a modal dialog: Escape leaves, Tab stays inside,
  the page behind stops scrolling, and focus returns afterwards.
- **Added:** `aria-busy` on the table and a screen-reader status message while
  loading.
- **Added:** `direction` on the table instance (`"ltr"` or `"rtl"`, measured
  from the page).
- **New:** animations. Rows glide when their order changes and fade in and
  out, detail panels open smoothly, and the sort arrow, checkboxes and selected
  count transition. Rows also glide when the filter row or the density
  changes, columns glide when they are hidden, shown, pinned or reordered, the
  search box slides out beside its button and back in, the toolbar buttons glide, and the
  selection banner and grouping drop zone slide in and out. On by default and
  off for reduced motion; `enableAnimations: false` turns it off.
- **New:** icon slots `pinLeft`, `pinRight`, `pinTop`, `pinBottom`,
  `clearSort` and `clearFilter`. Pinning to the left and right no longer
  share one icon (the row pins keep the plain pin by default), and "Clear
  sort" no longer shares `clearAll`. Overrides keep working: the pin slots fall back to `pin`,
  `clearSort` to `clearAll` and `clearFilter` to `filterOff`. Code that types
  a full `DataTableIcons` object must add the six keys.
- **Changed:** the filter-mode menu and a clear button sit inside the filter
  inputs (an input group) and in the global search box. Number, date and
  date-time filters gain a clear button, and each side of a range has its own.
- **Changed:** pinned columns and sticky pinned rows have a solid line on their
  inner edge, besides the shadow. A group header over a pinned edge column gets
  the line too.

### Changed

- **Changed:** the search button stays in the toolbar while the search box is
  open, and toggles it: a second click closes the box and clears the search.
  The box no longer closes when it loses focus while empty.
- **Changed:** pinned rows stay in view while scrolling (above the other rows
  under the sticky header, or below them). New `rowPinningDisplayMode`:
  `"top-and-bottom"` (default), `"top"`, `"bottom"`, `"static"` (the previous
  behavior), and `"select-top"` / `"select-bottom"`, where selecting a row pins
  it.
- **Changed:** dragging a column moves the whole column (body, filter and
  footer cells) with its header, and the other columns slide aside, without
  re-rendering rows; reduced motion turns the slide off.
- **Changed:** loading skeletons are drawn in each column, at its width and
  pinning, with bars of varying length that line up with the header. An
  explicit `showSkeletons: true` also covers rows already shown (e.g. while
  refetching) instead of dimming them. New `slotProps.skeleton` part.
- **Faster:** changing the density no longer re-renders every row; cells
  read their padding from a CSS variable the table root sets.
- **Faster:** virtualized tables now do work only for the rows on screen
  while scrolling, so large datasets scroll smoothly; row numbers no longer
  search every row for each numbered row, which speeds up paginated and
  non-virtualized tables too.
- **Changed:** `localization.filterModes` is merged with the built-in labels
  key by key, so adding a label no longer drops the others.
- **Unchanged API:** column pinning in `initialState` / `state` /
  `onColumnPinningChange` and in `table.getState()` keeps `left` / `right`, and
  the value returned by `table.getState()` keeps its `columnSizingInfo` name
  (the `columnSizingInfo` options below are renamed). The table instance keeps a
  stable identity across renders, and render contexts
  (`cell: ({ table }) => …`, likewise `header`, `footer`, `aggregatedCell`)
  still receive the enriched instance and are typed as such, so
  `table.getState()`, `table.dataTable` and the table's methods type-check.
- **Changed:** parts of the table re-render only for the state they show, and
  each row for its own selection and editing state. On 1,000 rows: selecting a
  row takes ~9 ms instead of ~57 ms, typing in a row editor ~4.5 ms instead of
  ~56 ms; sorting is ~10% faster.
- **Changed:** `range` / `range-slider` filters default to `betweenInclusive`
  (rows equal to a bound are kept, as in Material React Table).
- **Changed:** the column `fuzzy` filter mode now matches fuzzily, like the
  global search (it was a plain substring match); it does not reorder rows.
- **Changed:** date filters treat the chosen date as a whole day: `after`
  excludes the whole chosen day, `betweenDates` includes the whole end day.
- **Changed:** the page index is clamped to the last page when the row count
  shrinks (not while loading).
- **Changed:** a consumer-supplied `globalFilterFn` should keep a stable
  identity; a new function each render now re-filters every render.
- **Changed:** English numbers in row counts and pagination now show `1,000`;
  each locale formats its own numbers; date filters and the date picker follow
  `language` (Gregorian calendar); drag-and-drop announcements use column
  labels and row positions.
- **Changed:** `DataTableLocalization` has ten new required keys (the nine
  above plus `advancedFiltersMatch`). A custom localization that spreads
  `defaultLocalization` (or a locale) keeps compiling; one written out in full
  needs the new keys.
- **Changed:** cell and header alignment use logical classes: `meta.align`
  `"left"` / `"right"` mean the start / end of the cell (`text-start` /
  `text-end`), and pinned columns use `inset-inline-start` / `-end`. Left-to-
  right tables look the same.
- **Changed:** body rows re-render only when their own state (selection,
  expansion, pinning, editing) or something table-wide changes, so selecting a
  row or editing a cell no longer re-renders every row. Row and cell click
  handlers always call the latest callback.
- **Changed:** the advanced filter sentence is one localization key,
  `advancedFiltersMatch: (logic) => string`, so each language can place the
  All/Any picker where its grammar needs it. `advancedFiltersMatchLabel` and
  `advancedFiltersOf` are deprecated and unused; a custom localization that
  spreads `defaultLocalization` (or a locale) keeps compiling.

### Fixed

- **Fixed:** with cell editing on, an editable cell in a column with
  `meta.align` set to `"right"` or `"center"` keeps that alignment; its
  click-to-edit button aligned the value to the start.
- **Fixed:** a change to controlled UI state (`state.density`,
  `state.showColumnFilters`, …) shows on the next render; parts of the table
  could keep the previous value until another change.
- **Fixed (accessibility):** the columns the table adds itself (row actions,
  drag handle, row pin, single-select, expand) name their headers for screen
  readers; filter-row cells are cells, not column headers; the date filters'
  names include their visible text. Checked with axe in CI.
- **Fixed:** clicks on controls inside a row (edit, save, cancel, row-action
  menu and its items, expand, pin, copy, drag handle, inline editors) no longer
  also fire `onRowClick` / `onCellClick`.
- **Fixed:** picking a value in a `select` cell editor saves that value (cell
  mode exited without saving; table mode saved the previous pick).
- **Fixed:** columns nested inside header groups now get their variant's
  default filter mode and are excluded from auto-highlighting when they have a
  custom `cell`.
- **Fixed:** `enableRowPinning` without `enableRowNumbers` renders a pin column.
- **Fixed:** footer cells are opaque (sticky / pinned footers no longer show
  body text through) and honor `meta.align`.
- **Fixed:** `enableFilters: false` also ignores filters supplied through `state`.
- **Fixed:** a consumer `ref` on `<DataTable>` no longer disables
  `refs.tablePaperRef`.
- **Fixed:** switching a column's filter mode when it has no value no longer
  emits an `onColumnFiltersChange`.
- **Fixed:** the global search box follows `setGlobalFilter` /
  `resetGlobalFilter` and controlled state.
- **Fixed:** the edit modal closes instead of throwing when the edited row
  leaves `data`.
- **Fixed:** column ids with spaces or punctuation no longer break resizable
  column widths.
- **Fixed:** changing the global filter mode re-filters the rows.
- **Fixed:** the block compiles on `@tanstack/react-table` 9.3 (two row-model
  casts failed `tsc` in fresh installs). The registry now asks for `^9.3.1`.
- **Fixed:** pinned columns stay visible while scrolling sideways with column
  virtualization on, and the table can scroll all the way to its last column.
- **Fixed:** keyboard navigation reaches every row and column with
  virtualization on, skips over open detail panels, and keeps a single Tab stop.
- **Fixed:** `rowHeight` / `getRowHeight` set the whole row's height (the cell
  padding was added on top).
- **Fixed:** infinite scroll no longer misses the bottom when the browser
  reports several visibility changes at once.
- **Fixed:** grouped (multi-level) headers and footers line up with their
  columns under column virtualization.
- **Fixed:** keyboard navigation keeps working after the focused cell is
  scrolled out of a virtualized table.
- **Fixed:** grouped headers render a single column filter row (an empty row
  was added per group level).
- **Fixed:** date filters read date-only values (`"2025-01-10"`) as that local
  day; west of UTC they matched the previous day.
- **Fixed:** double-clicks on in-row controls no longer fire
  `onRowDoubleClick` / `onCellDoubleClick`.
- **Fixed:** with `enableFilters: false`, cells no longer highlight filter or
  search text kept in state.
- **Fixed:** the expand and row-actions columns no longer show a column drag
  grip.
- **Fixed:** column ids that differ only in non-ASCII letters (`fødsel`,
  `fådsel`) no longer share a resize width.
- **Fixed:** picking an option in a select editor keeps a numeric column's
  value a number.
- **Fixed:** the date filter pickers open on the selected month, not today's.
- **Fixed:** the search box keeps what the user is typing when a controlled
  `globalFilter` stores earlier keystrokes late (router or async state).
- **Fixed:** drag-and-drop announcements count rows across pages and name the
  group drop zone ("Group by Name") instead of its internal id.
- **Fixed:** page buttons, page-size options and row numbers use the
  language's digits (Persian, Nepali…), like the rest of the pagination text.

## 0.4.2

- **Changed default (surface color):** the table surface, header and body
  cells now use the shadcn card color (`bg-card`) instead of the page
  background, so the table matches a `<Card>` out of the box. No visible change
  in the default light theme; in dark mode the table reads as a raised card.
  Restore the old look for one table with
  `surfaceClassName="[--card:var(--background)]"`.
- **Fix (row hover and state highlights):** body cells are opaque (so pinned
  columns cover scrolled content), which hid the row's hover, open-menu and
  dragging highlights. Rows now publish their tint as `--row-tint` and cells
  paint it over the card, so hover, open-menu, selected and dragging states all
  show — including on rows with `onRowClick`.
- **Fix (pinned columns on selected rows):** selected-row cells no longer turn
  transparent, so content scrolled under a pinned column stays hidden. The
  selected accent bar now sits on the row's first cell.

## 0.4.1

- **Fix (infinite scroll):** the load trigger now fires when the table is
  scrolled horizontally. The bottom sentinel is pinned to the horizontal
  viewport (`position: sticky; left: 0`) so a wide, horizontally-scrolled table
  still registers the intersection and requests the next chunk.
- **Changed default:** `enableStickyFooter` now defaults to `false` (was `true`).
  `enableStickyHeader` still defaults to `true`; opt into a pinned footer
  explicitly when you have an aggregation/footer row.

## 0.4.0

- **Infinite row loading** (`enableInfiniteScroll`): append the next chunk of
  rows as the user scrolls near the bottom, driven by controlled
  `onLoadMore` / `hasNextPage` / `isFetchingNextPage` props (maps directly onto
  TanStack Query's `useInfiniteQuery`). A bottom sentinel + `IntersectionObserver`
  triggers the load; `infiniteScrollThreshold` (px, default 200) sets the
  prefetch distance. Enabling it hides the pager and renders one growing page.
  Works with or without row virtualization. New `loadingMore` localization
  string. See the [infinite scroll guide](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/infinite-scroll).
- **Row height control** (`rowHeight`, `getRowHeight`): set a flat pixel height
  for every row, or a per-row height via `getRowHeight(row) => number | "auto" |
null`. `"auto"` wraps and grows the row to fit its content — even with column
  resizing on (which otherwise clips cells to one line); a number pins the row
  and clips overflow. Per-row heights feed the virtualizer estimate, and `"auto"`
  rows are measured after render so variable heights virtualize accurately. See
  the [row height guide](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/row-height).

## 0.3.0

- While `enableStickyHeader` is on (the default), the scroll surface now gets
  a default viewport-bound max-height
  (`clamp(350px, calc(100dvh - 200px), 9999px)`), so tall content (long
  groups, trees, detail panels) scrolls internally under the pinned header
  instead of stretching the page — matching MRT's sticky-implies-bounded
  behavior. Override the bound with any `max-h-*` via `surfaceClassName`, or
  remove it (and the pinning) with `enableStickyHeader: false`.

## 0.2.0

- **Breaking:** removed the built-in export feature — `enableExport`,
  `exportFileName`, `exportToCsv` / `exportToExcel`, `DataTableExportMenu`,
  the `export` / `exportCsv` / `exportExcel` localization strings, and the
  `export` / `fileCsv` / `fileExcel` icons — along with the `papaparse` and
  `xlsx` dependencies. MRT ships no OOTB export either; the export guide now
  documents a bring-your-own recipe built on the table state model.

## 0.1.0

- CSV and Excel export engines (`papaparse`, `xlsx`) now load on demand
  instead of shipping in the initial bundle.
- CSV export neutralizes formula injection: string cells starting with
  `=`, `+`, `-`, `@`, tab, or CR are prefixed with `'`.
- `exportToCsv` / `exportToExcel` are now async (`Promise<void>`).
- Fixed `useControllableState` so functional updates queued in the same
  React batch chain correctly instead of overwriting each other.
- The registry item now carries its version in `meta.version`.
