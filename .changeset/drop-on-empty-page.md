---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** With a drag handle, a row released over nothing is no longer dropped on the closest drop zone or other table, nor on a row that a scrolling table has out of view (it also took the drop from a zone placed under that table), and a table whose rows can only be dragged out no longer calls `onRowDropRefused` for it. A table with row ordering still moves the row to the closest of its own rows.
