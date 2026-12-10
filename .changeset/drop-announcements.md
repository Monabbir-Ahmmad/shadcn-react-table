---
"@monabbir/shadcn-react-table": minor
---

**Changed:** In both drag modes, a table whose rows can be dragged out (`enableRowDragging`) but not reordered now calls `onRowDropRefused` when a row is dropped on another row of its own table (it used to do nothing), and a screen reader hears that the row cannot be dropped there. A row dropped on its own table's drop target, where nothing changes, is announced as cancelled, and inside a `DataTableDndProvider` nothing is announced while a row is over its own table's drop target (it used to read the raw id).
