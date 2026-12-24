# Table instance

`useDataTable` returns the standard TanStack table instance with three additions: the table's UI state in `table.getState()` (density, editing, filter modes…), methods to change it on `table` itself, and the resolved options and DOM refs on **`table.dataTable`**.

```tsx
table.beginCreate() // open the create-row form
table.setDensity("compact")
const density = table.getState().density
const isLoading = table.dataTable.isLoading
table.dataTable.refs.searchInputRef.current?.focus()
```

## Methods

| Method | Type | Default | Description |
| --- | --- | --- | --- |
| `setDensity` | `React.Dispatch<React.SetStateAction<Density>>` |  | Updates `density`. |
| `setIsFullscreen` | `React.Dispatch<React.SetStateAction<boolean>>` |  | Updates `isFullscreen`. |
| `setShowColumnFilters` | `React.Dispatch<React.SetStateAction<boolean>>` |  | Updates `showColumnFilters`. |
| `setShowGlobalFilter` | `React.Dispatch<React.SetStateAction<boolean>>` |  | Open or close the global search box. |
| `setColumnFilterMode` | `(columnId: string, mode: FilterMode) => void` |  | Switch a column's filter mode (resets the value when it becomes invalid). |
| `setGlobalFilterMode` | `(mode: GlobalFilterMode) => void` |  | Updates `globalFilterMode`. |
| `setAdvancedFilter` | `React.Dispatch<React.SetStateAction<AdvancedFilterGroup>>` |  | Updates `advancedFilter`. |
| `setShowAdvancedFilterPanel` | `React.Dispatch<React.SetStateAction<boolean>>` |  | Updates `showAdvancedFilterPanel`. |
| `autoSizeColumn` | `(columnId: string) => void` |  | Resize a single column to fit its widest value (header + data) in the rows of the current page, or in all of them without pagination. |
| `autoSizeAllColumns` | `() => void` |  | Auto-size every resizable visible column. |
| `setEditingCell` | `React.Dispatch<React.SetStateAction<EditingCell \| null>>` |  | Updates `editingCell`. |
| `setRowDraftValue` | `(columnId: string, value: unknown) => void` |  | Updates `rowDraftValue`. |
| `beginRowEdit` | `(row: DataTableRow<TData>) => void` |  | Enter row/modal editing for a row, seeding the draft from its values. |
| `beginCreate` | `() => void` |  | Open the create form, seeding the draft from `createRowDefaults`. |
| `cancelEdit` | `() => void` |  | Exit any editing/creating state, discarding the draft. |

## `table.dataTable`

| Member | Type | Default | Description |
| --- | --- | --- | --- |
| `localization` | `DataTableLocalization` |  | Text for every label, message and screen-reader string. Partial: missing keys fall back to English (or to `DataTableConfigProvider`). Install a locale item for a full language. |
| `icons` | `DataTableIcons` |  | Override any subset of the table's icons. |
| `columnFilterModeOptions` | `FilterMode[] \| undefined` |  | Table-wide filter-mode menu modes, if restricted. |
| `showProgressBars` | `boolean` |  | Show the top progress bar. Default: `isLoading \|\| isSaving`. |
| `showSkeletons` | `boolean` |  | Show skeleton rows while the body is empty. Default: `isLoading`. Passing `true` also covers rows already shown with skeletons (e.g. while refetching), instead of dimming them. |
| `showSkeletonsOverRows` | `boolean` |  | Whether skeletons also cover rows already shown (`showSkeletons: true` was passed explicitly). |
| `showLoadingOverlay` | `boolean` |  | Dim existing rows with an overlay while loading. Default: `isLoading`. |
| `enableColumnFilters` | `boolean` |  | Whether per-column filters are on. |
| `enableColumnAutosize` | `boolean` |  | Double-clicking a column's resize handle auto-sizes it to fit its widest value in the rows of the current page (in all of them without pagination). Defaults to `enableColumnResizing`. When off, double-click resets the column to its default size instead. |
| `enableRowOrdering` | `boolean` |  | Drag-and-drop row reordering (adds a drag-handle column, or none with `rowDragMode: "row"`). A function decides per row, like TanStack's `enableRowSelection`: a row it refuses has no handle and cannot be dragged, but it stays a drop target. It also decides which rows `enableRowDragging` can drag out. Pass a stable function: a new one draws every row again. |
| `getRowCanDrag` | `(row: DataTableRow<TData>) => boolean` |  | Whether a row can be dragged, when `enableRowOrdering` is a function. |
| `enableExpanding` | `boolean` |  | Row expansion (tree sub-rows and/or detail panels). Auto-on with grouping or when `renderDetailPanel`/`getSubRows` is provided. |
| `enableEditing` | `boolean` |  | Whether editing is on (a per-row `enableEditing` function counts). |
| `getCanEditRow` | `(row: DataTableRow<TData>) => boolean` |  | Whether a row can be edited: the `enableEditing` function's answer, or `enableEditing` itself. |
| `cancelEditing` | `() => void` |  | Cancel as the user does: calls `onEditingRowCancel` / `onCreatingRowCancel`, then `cancelEdit`. |
| `displayColumnDefOptions` | `\| Partial< Record<DisplayColumnId, Partial<DataTableColumnDef<TData, unknown>>> > \| undefined` |  | Overrides for the columns the table adds itself, by id. A new object re-renders the rows, so memoize it when you pass functions. |
| `defaultDisplayColumn` | `Partial<DataTableColumnDef<TData, unknown>> \| undefined` |  | Overrides for every column the table adds itself. |
| `slotProps` | `DataTableSlots<TData> \| undefined` |  | Props for the table's parts; see the `slotProps` option. |
| `enableRowSelection` | `boolean` |  | Whether rows can be selected. |
| `refs` | `DataTableRefs` |  | DOM refs to the table's structural elements (populated after mount). |
| `isLoading` | `boolean` |  | Show the loading affordances (progress bar; skeletons when empty; a dimming overlay over existing rows). Toggle each independently below. |
| `isSaving` | `boolean` |  | Show the progress bar for an in-flight save/mutation. Defaults the progress bar on without replacing rows with skeletons, and turns Save off in the row and create forms. |
| `enableFacetedValues` | `boolean` |  | Compute faceted unique values / min-max (auto select options + range bounds). Default true; disable to skip the faceted row models. |
| `enableColumnActions` | `boolean` |  | Shows the column-actions menu in each header (sort, filter, pin, hide, group…). Default `true`. |
| `enableColumnFilterModes` | `boolean` |  | Show the filter-mode menu adornment on filter fields. Default true. |
| `enableFilterMatchHighlighting` | `boolean` |  | Highlight matched substrings in cells. Default true. |
| `enableGlobalFilter` | `boolean` |  | Show the expandable global search in the toolbar. Default true. |
| `enableGlobalFilterModes` | `boolean` |  | Show the global search mode menu (fuzzy/contains/…). Default true. |
| `filterFns` | `Record<string, DataTableFilterFn<TData>>` |  | Your own filter functions, by name (TanStack's filter function signature). Name one on a column's `filterFn`, as a column's `meta.filterMode`, or in `columnFilterModeOptions` / `globalFilterModeOptions` to offer it in the mode menus (labelled by `localization.filterModes[name]`, else the name). The names are read when the table is created; the functions stay current. |
| `globalFilterModeOptions` | `GlobalFilterMode[]` |  | Restrict (and order) the global search mode menu: built-in modes and custom `filterFns` names. |
| `enableBatchRowSelection` | `boolean` |  | Shift-click a row's checkbox to select (or clear) every row since the last one clicked. Default true. |
| `pageSizeOptions` | `number[]` |  | Choices in the rows-per-page select. Default `[5, 10, 25, 50, 100]`. |
| `enableAdvancedFilter` | `boolean` |  | Enable the advanced filter panel: compound rules joined by AND/OR, applied on top of the per-column filters. A toolbar button opens the panel and shows the active-rule count. Default false. |
| `enableColumnOrdering` | `boolean` |  | Drag-and-drop column reordering (adds a grip to each header). |
| `enableColumnPinning` | `boolean` |  | Column pinning (left/right) via the column-actions menu + sticky columns. |
| `enableColumnResizing` | `boolean` |  | Column resizing via an edge drag handle. |
| `layoutMode` | `LayoutMode` |  | How the table sizes its columns. `"semantic"` (default) uses the browser's table layout. `"grid"` keeps every column at its size and shares the spare width between the growing columns by weight (see the column's `meta.grow`; the table's own columns never grow), so the table fills its container. `"grid-no-grow"` keeps every column at its size and the table as wide as its columns. |
| `rowDragMode` | `"handle" \| "row"` |  | What starts a row drag (`enableRowOrdering`, `enableRowDragging`): the injected handle column ("handle", default) or the row itself ("row": no handle column). In "row" mode a row is dropped onto another one (see `onRowOrderChange`), the other rows stay in place and a preview follows the pointer. It starts with the mouse (outside the row's controls and `data-no-row-drag` content), a press and hold on a touch screen, or Space on a cell (keyboard navigation on). Do not change it while a row is being dragged. |
| `enableRowPinning` | `boolean` |  | Row pinning (top) via a pin toggle in the row-number column. |
| `enableRowNumbers` | `boolean` |  | Adds a leading row-number column. |
| `rowNumberMode` | `"static" \| "original"` |  | "static" tracks the current view (page-aware); "original" uses source index. |
| `enableRowDragging` | `boolean` |  | Adds a drag handle to each row (none with `rowDragMode: "row"`) for moving rows out of the table — to another table or a drop zone in the same `DataTableDndProvider` — without reordering inside it (combine with `enableRowOrdering` for both). Default false. |
| `onRowDragEnd` | `(props: { row: DataTableRow<TData> table: DataTableInstance<TData> over: RowDropTarget }) => void` |  | Called when a row is dropped on another table or a drop zone in the same `DataTableDndProvider`. Move the row in your data. |
| `onRowOrderChange` | `(activeRowId: string, overRowId: string) => void` |  | Called on a row drag-and-drop reorder; the consumer reorders its data. With `rowDragMode: "row"`, the row was dropped onto `overRowId` (to put it under that row, for instance), not moved to its place. |
| `canDropRow` | `( row: DataTableRow<TData>, target: DataTableRow<TData> ) => boolean` |  | With `rowDragMode: "row"`, whether `row` may be dropped on `target`. Both rows are as they are in your data, whatever the sorting and the filters. The row under the pointer is highlighted only when it may take the drop. A refused drop does not call `onRowOrderChange`; it calls `onRowDropRefused`, to tell the user why nothing moved. A screen reader hears that the row cannot be dropped there, then that the drag was cancelled. It does not apply to a drop on another table or on a drop zone, and it is not asked without `enableRowOrdering`, which then refuses every drop on a row of the same table. It runs while a row is dragged (at least when the row under the pointer changes, to draw its highlight), for the screen reader and when the row is dropped. Its answer must not change during a drag: the highlight is not drawn again until the pointer moves onto another row. Keep it quick, without side effects, and never throw. |
| `onRowDropRefused` | `(activeRowId: string, overRowId: string) => void` |  | Called when a row is dropped on another row of its own table that it may not go on: `canDropRow` refuses it, or `enableRowOrdering` is off. The drop moves nothing and does not call `onRowOrderChange`. Both are row ids, as for `onRowOrderChange`. Not called for a drop on the row itself, on another table or on a drop zone. |
| `enableGrouping` | `boolean` |  | Row grouping (group-by menu + drop-to-group zone + aggregated group rows). |
| `enableStickyFooter` | `boolean` |  | Pin the footer (aggregation/footer cells) to the bottom of the surface. Default false. |
| `rowPinningDisplayMode` | `RowPinningDisplayMode` |  | Where pinned rows show and how rows get pinned (see {@link RowPinningDisplayMode}). Default `"top-and-bottom"`. |
| `enableTableHead` | `boolean` |  | Render the header rows. Default true; `false` shows the body only. |
| `enableTableFooter` | `boolean` |  | Render the footer rows when columns define a `footer`. Default true. |
| `enableExpandAll` | `boolean` |  | Show the expand-all toggle in the expand column's header. Default true. |
| `renderDetailPanel` | `(props: { row: DataTableRow<TData> table: DataTableInstance<TData> }) => React.ReactNode` |  | Render an expanding detail panel for each row. |
| `editDisplayMode` | `EditDisplayMode` |  | How edits are surfaced. Default "cell". |
| `createDisplayMode` | `CreateDisplayMode` |  | How the create form is surfaced, independent of `editDisplayMode`: `"modal"` (dialog, default), `"row"` (an inline editable row at the top of the table), or `"custom"` (you render it from `isCreating` + `rowDraft`). |
| `enableClickToCopy` | `ClickToCopyOption<TData>` |  | Copy cells on click (`true`), from the cell menu (`"context-menu"`), or decide per cell with a function. Per-column override via meta. |
| `enableCellActions` | `boolean \| ((cell: DataTableCell<TData, unknown>) => boolean)` |  | A right-click menu on each cell with built-in Copy (when click-to-copy is on) and Edit (when the cell is editable) items, or a function deciding per cell. `renderCellActionMenuItems` customizes it. Default false. |
| `onEditingCellSave` | `(props: { row: DataTableRow<TData> column: DataTableColumn<TData, unknown> value: unknown table: DataTableInstance<TData> }) => void` |  | Called when a cell edit is committed (cell and table editing) with the new `value`. Persist it; the table does not change `data` itself. |
| `onEditingRowSave` | `(props: { row: DataTableRow<TData> values: Record<string, unknown> table: DataTableInstance<TData> exit: () => void }) => void` |  | Called when a row edit is saved (row and modal editing) with the edited `values`. Call `exit()` to leave editing, e.g. after the save succeeds. It closes only the form this save came from, not one opened since. |
| `onCreatingRowSave` | `(props: { values: Record<string, unknown> table: DataTableInstance<TData> exit: () => void }) => void` |  | Called when the new-row editor is saved with the row's `values`. Call `exit()` to close it; it closes only the form this save came from. |
| `onEditingRowCancel` | `(props: { row: DataTableRow<TData> table: DataTableInstance<TData> }) => void` |  | Called when the user cancels a row edit (Cancel, closing the dialog). |
| `onCreatingRowCancel` | `(props: { table: DataTableInstance<TData> }) => void` |  | Called when the user cancels the create form. |
| `renderEditRowDialogContent` | `( props: EditDialogContentProps<TData> & { row: DataTableRow<TData> } ) => React.ReactNode` |  | Replace the edit dialog's content. You get the built-in fields as `internalEditComponents`, plus `save()` / `cancel()`. |
| `renderCreateRowDialogContent` | `( props: EditDialogContentProps<TData> ) => React.ReactNode` |  | Replace the create dialog's content (same props, without `row`). |
| `positionCreatingRow` | `"top" \| "bottom" \| number` |  | Where the inline create row (`createDisplayMode: "row"`) appears: `"top"` (default), `"bottom"`, or a row index on the current page to insert it before (with row virtualization an index means `"top"`). |
| `renderRowActions` | `(props: { row: DataTableRow<TData> table: DataTableInstance<TData> }) => React.ReactNode` |  | Your own content in the row-actions column, shown next to the built-in edit button and menu. |
| `renderCellActionMenuItems` | `(props: { cell: DataTableCell<TData, unknown> row: DataTableRow<TData> table: DataTableInstance<TData> /** The built-in items (Copy, Edit) the menu shows for this cell. */ internalMenuItems: React.ReactNode closeMenu: () => void }) => React.ReactNode` |  | The contents of the right-click menu on each cell (turns the menu on). Include `internalMenuItems` to keep the built-in Copy / Edit items. |
| `renderRowActionMenuItems` | `(props: { row: DataTableRow<TData> table: DataTableInstance<TData> /** The built-in items (Edit, when the row can be edited). */ internalMenuItems: React.ReactNode closeMenu: () => void }) => React.ReactNode` |  | Render a kebab menu in the row-actions column. Returns the menu items (e.g. `<DropdownMenuItem>`); injects the actions column automatically. While editing is on, the Edit action moves into this menu: include `internalMenuItems` to keep it. |
| `renderColumnActionsMenuItems` | `(props: { column: DataTableColumn<TData, unknown> table: DataTableInstance<TData> /** The built-in items (sort, filter, hide, group, pin). */ internalMenuItems: React.ReactNode closeMenu: () => void }) => React.ReactNode` |  | The contents of every column-actions menu. Return your items (e.g. `<DropdownMenuItem>`) with `internalMenuItems` where the built-in ones should go, or leave it out to replace them. |
| `renderColumnFilterModeMenuItems` | `(props: { column: DataTableColumn<TData, unknown> modes: FilterMode[] currentMode: FilterMode onSelect: (mode: FilterMode) => void table: DataTableInstance<TData> }) => React.ReactNode` |  | Replace the radio items in a column's filter-mode menu. Render your own items and call `onSelect(mode)` to switch; `modes` is the allowed set. |
| `renderGlobalFilterModeMenuItems` | `(props: { modes: GlobalFilterMode[] currentMode: GlobalFilterMode onSelect: (mode: GlobalFilterMode) => void table: DataTableInstance<TData> }) => React.ReactNode` |  | Replace the radio items in the global-search mode menu. Render your own items and call `onSelect(mode)` to switch; `modes` is the allowed set. |
| `onRowClick` | `(props: RowEvent<TData>) => void` |  | Fired when a body row is clicked / double-clicked. |
| `onRowDoubleClick` | `(props: RowEvent<TData>) => void` |  | Called when a row is double-clicked. Double-clicks on controls inside the row (edit, expand, pin…) are ignored. |
| `onCellClick` | `(props: CellEvent<TData>) => void` |  | Fired when a body cell is clicked / double-clicked. |
| `onCellDoubleClick` | `(props: CellEvent<TData>) => void` |  | Called when a cell is double-clicked. Double-clicks on controls inside the cell are ignored. |
| `enableRowVirtualization` | `boolean` |  | Virtualize body rows for large datasets (recommended past ~100 rows). The table surface becomes the scroll container — give it a bounded height via `className`/`style` (defaults to `max-h-[600px]`). Rows can still be dragged: the dragged row stays rendered while the drag scrolls. |
| `enableColumnVirtualization` | `boolean` |  | Virtualize columns for very wide tables. Applies fixed column widths; works with column pinning (pinned columns stay rendered), column ordering and grouped headers. |
| `estimateRowHeight` | `number` |  | Estimated row height (px) for the virtualizer. Default 52. |
| `virtualOverscan` | `number` |  | Extra rows rendered above/below the viewport. Default 8. |
| `rowHeight` | `number` |  | Flat height (px) applied to every row. Overridden per-row by `getRowHeight`. Also seeds the virtualizer estimate. |
| `getRowHeight` | `(row: DataTableRow<TData>) => number \| "auto" \| null` |  | Per-row height. Return a px number to pin the row, `"auto"` to let it wrap and grow to fit its content (even with column resizing on), or `null` to fall back to `rowHeight` / the density default. Applies to data rows. |
| `rowVirtualizerOptions` | `RowVirtualizerOptions<TData>` |  | Partial `@tanstack/react-virtual` options merged into the row virtualizer (overrides the built-in `count`/`estimateSize`/`overscan`/`measureElement`). A `rangeExtractor` picks the rendered rows; a row being dragged is added to its result. `scrollMargin` and the `scrollPadding*` options default to the heights of the header, footer and pinned rows around the rows. Accepts an object or a `({ table }) => options` function. |
| `columnVirtualizerOptions` | `ColumnVirtualizerOptions<TData>` |  | Partial `@tanstack/react-virtual` options merged into the column virtualizer. A `rangeExtractor` picks the rendered columns; pinned columns are added to its result. Accepts an object or a `({ table }) => options` function. |
| `rowVirtualizerInstanceRef` | `React.RefObject<DataTableRowVirtualizer \| null>` |  | Ref populated with the row `Virtualizer` instance for imperative control (e.g. `scrollToIndex`). Only set when `enableRowVirtualization`. |
| `columnVirtualizerInstanceRef` | `React.RefObject<DataTableColumnVirtualizer \| null>` |  | Ref populated with the column `Virtualizer` instance. Only set when `enableColumnVirtualization`. |
| `enableStickyHeader` | `boolean` |  | Pin the header rows to the top of the scrollable surface. Also gives the surface a default viewport-bound max-height (`clamp(350px, 100dvh - 200px, 9999px)`) so tall content scrolls internally; override the bound with `slotProps.surface`. Default true. |
| `enablePagination` | `boolean` |  | Splits rows into pages with pagination controls. Default `true`; turn it off for virtualization or infinite scroll. |
| `enableInfiniteScroll` | `boolean` |  | Load more rows as the user scrolls near the bottom (infinite append). When on, the pager is hidden and pagination is forced to a single growing page, so all appended rows render. Fully controlled: the table calls `onLoadMore` only when the bottom sentinel nears the viewport AND `hasNextPage` AND `!isFetchingNextPage`. Pairs directly with TanStack Query's `useInfiniteQuery` (`fetchNextPage`/`hasNextPage`/`isFetchingNextPage`). Default false. |
| `onLoadMore` | `() => void` |  | Called to request the next chunk, once each time the bottom comes near. Append the result to `data`, in a new array also when the chunk was empty: the next one follows, up to 10 times in a row without new rows. After a load that left the same array (it failed), it is called again when the user scrolls away and back. |
| `hasNextPage` | `boolean` |  | Whether more rows remain to be loaded. Default false. |
| `isFetchingNextPage` | `boolean` |  | Whether a load is currently in flight (blocks re-triggering). Default false. |
| `infiniteScrollThreshold` | `number` |  | Distance in px from the bottom at which to prefetch. Default 200. |
| `positionPagination` | `"top" \| "bottom" \| "both" \| "none"` |  | Where the pagination controls render. Default "bottom". "none" keeps pagination active but hides the controls. |
| `paginationDisplayMode` | `PaginationDisplayMode` |  | Pagination control style: `"default"` (range label + first/prev/next/last buttons), `"pages"` (numbered page buttons), or `"custom"` (render your own via `renderBottomToolbarCustomActions`). Default "default". |
| `columnFilterDisplayMode` | `ColumnFilterDisplayMode` |  | Where column filter inputs live: `"subheader"` (a filter row under the header, default), `"popover"` (per-column popovers opened from the column header), or `"custom"` (you render them). |
| `positionGlobalFilter` | `"left" \| "right" \| "none"` |  | Which toolbar region the global search renders in. Default "right" (the internal-actions cluster). "left" places it next to the title/actions; "none" hides it (same as `enableGlobalFilter: false`). |
| `positionToolbarAlertBanner` | `"top" \| "bottom" \| "head-overlay" \| "none"` |  | Where the row-selection alert banner renders: above the table (`"top"`, default), below it (`"bottom"`), over the header row (`"head-overlay"`, with the select-all checkbox, so selecting rows does not move the table; needs the table head), or nowhere (`"none"`). |
| `positionToolbarDropZone` | `"top" \| "bottom" \| "both" \| "none"` |  | Where the group-by drop zone renders (grouping only). Default "top". |
| `enableTreeGuides` | `boolean` |  | Tree data: draw a vertical guide line per depth level, full row height. With `positionExpandColumn: "inline"` each level is as wide as the chevron slot and its gap; without it, a narrower level. |
| `selectAllMode` | `"page" \| "all"` |  | Select-all scope for the header checkbox: the current page ("page", default) or every row ("all"). |
| `enableSelectAll` | `boolean` |  | Show the select-all checkbox in the selection column header. Default true. |
| `enableTopToolbar` | `boolean` |  | Shows the toolbar above the table (title, search, filters, view options). Default `true`. |
| `enableBottomToolbar` | `boolean` |  | Shows the toolbar below the table (pagination, custom actions). Default `true`. |
| `enableDensityToggle` | `boolean` |  | Show the density toggle in the toolbar. Default true. |
| `enableFullscreenToggle` | `boolean` |  | Show the full-screen toggle in the toolbar. Default true. |
| `enableToolbarInternalActions` | `boolean` |  | Show the toolbar's internal icon-action cluster (search, filters, column visibility, density, full screen). Default true. Hides the whole cluster at once; use the per-item flags for finer control. |
| `enableKeyboardNavigation` | `boolean` |  | Cell keyboard navigation with a single Tab stop: arrow keys, Home/End, PageUp/PageDown, Enter or F2 to activate a cell, Ctrl+C to copy it. Also makes the table an ARIA grid. Default `true`. |
| `enableAnimations` | `boolean` |  | Animate the table: rows glide when their order changes, fade in and out when they enter or leave the data, detail panels open and close smoothly, and the sort arrow, selection checkboxes and selected count transition. Always off when the user prefers reduced motion. Retime it with the CSS variables `--dt-motion-duration`, `--dt-motion-duration-fast` and `--dt-motion-ease` on the table. |
| `title` | `React.ReactNode` |  | Heading shown at the start of the top toolbar. |
| `renderTopToolbarCustomActions` | `( props: DataTableSlotProps<TData> ) => React.ReactNode` |  | Custom content rendered in the top toolbar's left region (next to the title), e.g. bulk-action buttons. |
| `renderTopToolbar` | `(props: DataTableSlotProps<TData>) => React.ReactNode` |  | Replace the entire top toolbar with custom content. |
| `renderBottomToolbar` | `(props: DataTableSlotProps<TData>) => React.ReactNode` |  | Replace the entire bottom toolbar (pagination region) with custom content. |
| `renderToolbarInternalActions` | `( props: DataTableSlotProps<TData> ) => React.ReactNode` |  | Replace the top toolbar's internal icon-action cluster with custom content. |
| `renderBottomToolbarCustomActions` | `( props: DataTableSlotProps<TData> ) => React.ReactNode` |  | Custom content rendered in the bottom toolbar's left region (next to pagination), e.g. summary text or actions. |
| `renderCaption` | `(props: DataTableSlotProps<TData>) => React.ReactNode` |  | Render a `<caption>` for the table (e.g. an accessible summary). |
| `renderEmpty` | `(props: DataTableSlotProps<TData>) => React.ReactNode` |  | Content shown when there are no rows. Defaults to `localization.noRecordsToDisplay`. |

> **Everything else is TanStack:** All standard instance methods — `getState`, `getRowModel`, `getColumn`,
>   `setPageIndex`, `getFilteredRowModel`, `resetSorting`, … — are available
>   directly on `table` as usual.
