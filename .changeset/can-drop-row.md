---
"@monabbir/shadcn-react-table": minor
---

**New:** With `rowDragMode: "row"`, the row under the pointer is highlighted while a row is dragged over it, and `canDropRow` can refuse a drop target: a refused drop does not call `onRowOrderChange`, and a screen reader hears it as cancelled.
