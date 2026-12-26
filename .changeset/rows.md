---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Selection, row numbers and expanded or grouped rows:

- The selection banner counts right with server pagination, trees, groups and filters, and stays on pages without selected rows. **Clear selection** clears everything.
- Shift-clicking a range selects the rows under collapsed parents, and skips rows that cannot be selected. A row shows a selection that was made while the table was still mounting, such as in a layout effect.
- Rows follow a changed answer of `enableRowSelection` or `enableEditing`, and cells follow a changed value in `table.options.meta`.
- A pinned row from another page shows its own number.
- With `enableGrouping` off, a leftover `grouping` state no longer empties the column's cells.
- A click in a dialog or menu that a cell opens no longer calls `onRowClick` or `onCellClick`.
