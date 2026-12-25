---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** A top toolbar replaced with `renderTopToolbar` was not drawn again when the row selection changed, so a count of selected rows in it kept its old value. `DataTableToolbar` and `DataTableBottomToolbar` placed in your own layout (inside `DataTableProvider`) were not drawn again when the table state changed: the search box did not open from its button, the page range stayed on the first page, and `renderTopToolbarCustomActions`, `renderToolbarInternalActions`, `renderBottomToolbarCustomActions` and `renderBottomToolbar` kept what they first drew. All of these now follow the state like the toolbars that `<DataTable>` draws itself: they are drawn again when it changes, but not when only `editingCell`, `editingRowId` or `rowDraft` changes. A replaced top toolbar is also no longer drawn again each time a virtualized table scrolls.
