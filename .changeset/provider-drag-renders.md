---
"@monabbir/shadcn-react-table": patch
---

**Changed:** Dragging a row between the tables of a `DataTableDndProvider` is lighter. The tables no longer render again when the provider renders, when a drag starts or when the row moves over another table; only the mark on the table under the row (`data-drop-target`) changes.
