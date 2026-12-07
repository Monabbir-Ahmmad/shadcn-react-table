---
"@monabbir/shadcn-react-table": minor
---

**New:** With `rowDragMode: "row"`, the row under the pointer is highlighted while a row is dragged over it, and `canDropRow` can refuse a drop target: a refused drop does not call `onRowOrderChange` but `onRowDropRefused` (new, with the ids of the two rows, to tell the user why nothing moved), a screen reader hears that the row cannot be dropped there (new localization key `dragOverRefused`, required in a `DataTableLocalization` you write in full), and the drop is announced as cancelled. In both drag modes, a row dropped on its own table's drop target, where nothing changes, is also announced as cancelled, a table whose rows can be dragged out but not reordered announces a row over a row of its own table as one that cannot be dropped there, and inside a `DataTableDndProvider` nothing is announced while a row is over its own table's drop target (it used to read the raw id).
