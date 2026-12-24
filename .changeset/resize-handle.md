---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The resize handle of a column group now works from the keyboard. The arrow keys, Home and End resize the columns under it together, within the `minSize` and `maxSize` of each one, Enter or a double click fits each of them, and screen readers hear the real width of the group. A click on a resize handle no longer changes `columnSizing`, so with `layoutMode: "grid"` the column keeps growing with the table. A press with the right mouse button no longer starts a resize.
