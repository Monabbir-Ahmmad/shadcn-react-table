---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Drag and drop:

- Dragging a column no longer shifts the pinned ones, and one dropped on a pinned column stays where it was. A column that `columnOrder` does not name can be moved.
- With `positionToolbarDropZone: "both"`, each group zone takes a drop. The up and down arrow keys move a column onto a group zone, and one with `enableGrouping: false` is not grouped by a drop.
- With a drag handle, a row released over nothing is no longer dropped on another table or drop zone, and a group header row is not a drop target.
- Columns and rows can be dragged when a row and a column have the same id.
- With `rowDragMode: "row"`, pressing in a rich-text box no longer drags the row, and the selection banner no longer throws the table down the page.
- Nothing slides during a drag with `enableAnimations: false` or reduced motion.
