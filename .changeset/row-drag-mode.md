---
"@monabbir/shadcn-react-table": minor
---

**New:** Rows can be dragged by the row itself (`rowDragMode: "row"`) instead of a handle column. The drag starts with the mouse, a press and hold on a touch screen, or a plain Space on a cell, and `onRowOrderChange` reports the row it was dropped onto. A screen reader hears its own instructions in this mode, on the cells of each draggable row (new localization key `dragInstructionsRow`, required in a full `DataTableLocalization`, so a translation you wrote as one needs it: Enter does not pick a row up).
