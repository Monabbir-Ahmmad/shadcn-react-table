---
"@monabbir/shadcn-react-table": patch
---

**Changed:** Behavior to check when you upgrade:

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
