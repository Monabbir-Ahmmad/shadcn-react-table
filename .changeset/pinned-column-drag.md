---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Dragging a column no longer shifts a pinned one or moves the others by the wrong distance. A column dropped on a pinned one stays where it was, unless the middle of its header is still beside the pinned column (a wide column held near one end): then it goes where its header is. Under a column group a dragged column changes places with its neighbour as soon as it does in a table without groups.
