---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Dragging a column no longer shifts a pinned one or moves the others by the wrong distance. A column dropped on a pinned one stays where it was, unless the middle of its header is still beside the pinned column (a wide column held near one end): then it goes where its header is. Holding a column at the edge of the table no longer scrolls past the table's end, which carried the columns pinned to the right away from under the pointer and moved the column after all. Under a column group a dragged column changes places with its neighbour as soon as it does in a table without groups.
