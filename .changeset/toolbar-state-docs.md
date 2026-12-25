---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The docs said that the toolbar's render options always see the current state. Inside `<DataTable>`, `renderTopToolbarCustomActions`, `renderToolbarInternalActions` and `renderBottomToolbarCustomActions` are drawn again when the state changes, but not when only the cell or row being edited or the row draft changes (`editingCell`, `editingRowId`, `rowDraft`): show those inside `table.Subscribe`.
