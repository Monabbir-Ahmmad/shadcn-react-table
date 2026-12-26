---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Parts of the table in your own layout (inside `DataTableProvider`), and toolbars that you draw yourself:

- `DataTablePagination`, `DataTableGlobalFilter`, `DataTableAlertBanner`, `DataTableToolbar` and all the other parts follow the table state by themselves. They kept what they first drew: the page range stayed on the first page, and the search box did not open.
- They, and `<DataTable>`, also follow new data and options when their table comes from `useDataTableInstance()`. A footer could keep showing "0–0 of 0" after the rows had loaded.
- A `DataTableDropToGroupZone` that you place takes a dragged column. The `<DataTable>` of the same table has to be on the page.
- `DataTableBottomToolbar` can be placed next to `<DataTable>`: `enableBottomToolbar: false` now turns off only the table's own.
- `renderTopToolbar` and `renderCaption` follow the row selection.
- The toolbars, `renderTopToolbar`, `renderCaption` and these parts (not the edit dialog) are not drawn again when only `editingCell`, `editingRowId` or `rowDraft` changes: show those inside `table.Subscribe`.
- A banner, group zone, filter dialog or pagination that you place can show twice, since `<DataTable>` can draw its own. The [composition guide](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/composition#your-own-layout) says how to turn that off.
