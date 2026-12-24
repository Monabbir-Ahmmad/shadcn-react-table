---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** With a drag handle, a group header row is no longer a drop target, as with `rowDragMode: "row"`. `onRowOrderChange` got the made-up id of the group, and so did `onRowDragEnd` for a row from another table. The keyboard now steps over the group header to the next row.
