---
"@monabbir/shadcn-react-table": patch
---

**Changed:** More speed in large tables:

- Filtering and searching are faster, and an `autocomplete` filter suggests up to 100 values at a time (typing finds the others).
- Rows are set up for drag and drop only when they can be dragged, so tables show faster and dragging a column no longer draws every row. Dragging rows between the tables of a `DataTableDndProvider` no longer draws the tables again.
- `table.autoSizeAllColumns()` no longer blocks the page in long tables with spanned cells, and calls `onColumnSizingChange` once.
- Inline `renderRowActions` and `renderRowActionMenuItems` functions no longer rebuild the row controls on each render, which closed an open menu and dropped the focus.
- A controlled `expanded` or `rowPinning` state that is a new object on every render no longer measures all rows each time.
