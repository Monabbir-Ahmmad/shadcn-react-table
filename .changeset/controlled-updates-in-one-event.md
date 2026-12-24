---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Two updates of the same controlled UI state in one event no longer lose the first one. With `state.rowDraft` or `state.columnFilterModes` in your own state, calling `table.setRowDraftValue()` or `table.setColumnFilterMode()` for two columns in one handler kept only the last column.
