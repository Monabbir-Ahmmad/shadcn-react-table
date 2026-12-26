---
"@monabbir/shadcn-react-table": minor
---

**Changed:** Large tables do much less work, because body rows are drawn again only for what they show. **This can break a table you have.** A custom `cell`, `renderRowActions`, `renderDetailPanel` or `slotProps` function for rows can keep showing an old value of these:

- **Table state** (`isFullscreen`, `showColumnFilters`, `showGlobalFilter`, `showAdvancedFilterPanel`): draw it inside `<table.Subscribe selector={(state) => state.isFullscreen}>`. In a `cell`, render a component that takes the table from `useDataTableInstance()` and subscribes there. For a `slotProps` function, keep the value in your own state (`state: { isFullscreen }` with `onIsFullscreenChange`) and use it in a function written inline in the `useDataTable` call.
- **Options** (`isLoading`, `isSaving`, `isFetchingNextPage`), such as a button that is turned off while `isSaving`: pass the value through the table's `meta` option and read it from `table.options.meta`. Except in a `cell`, since `columns` must stay the same array, a function written inline in the `useDataTable` call can also use your own value (`disabled={isSaving}`, not `table.dataTable.isSaving`). A new function in `meta` redraws nothing: if a cell calls one while it draws, put the value its result depends on in `meta` too.

[Functions that read the table state](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/slot-props#functions-that-read-the-table-state) has examples, and says what works with React Compiler. In return, opening the filter row, the search box or full screen, loading and saving no longer redraw the rows, scrolling a virtualized table no longer redraws its open detail panels, and expanding a row usually redraws only that row and the ones it moves.
