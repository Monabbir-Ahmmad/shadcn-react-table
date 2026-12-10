---
"@monabbir/shadcn-react-table": minor
---

**New:** With `rowDragMode: "row"`, the row under the pointer is highlighted while a row is dragged over it, and `canDropRow` can refuse a drop target: a refused drop does not call `onRowOrderChange` but `onRowDropRefused` (new, with the ids of the two rows, to tell the user why nothing moved), a screen reader hears that the row cannot be dropped there (new localization key `dragOverRefused`, required in a `DataTableLocalization` you write in full), and the drop is announced as cancelled.
