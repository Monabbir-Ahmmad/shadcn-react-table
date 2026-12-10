---
"@monabbir/shadcn-react-table": minor
---

**New:** Rows can be dragged by the row itself (`rowDragMode: "row"`) instead of a handle column. The drag starts with the mouse, a press and hold on a touch screen, or Space on a cell, and `onRowOrderChange` reports the row it was dropped onto. A screen reader hears its own instructions in this mode (new localization key `dragInstructionsRow`, required in a full `DataTableLocalization`, so a translation you wrote as one needs it: Enter does not pick a row up).

**Fixed:** A row picked up with the keyboard moves from row to row with the up and down arrows, in both drag modes. It no longer jumps to a column header or a group drop zone far away, and it no longer slides sideways when the row is as high as its preview.
