---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The rows are filtered again when a column's filter mode changes and its value stays, as when a saved view sets `state.columnFilterModes`, or when `meta.filterMode` changes. They kept the result of the old mode. A column with its own `filterFn` no longer shows a filter mode menu, which had no effect there. With `manualFiltering` the menu stays, since your server can read the mode.
