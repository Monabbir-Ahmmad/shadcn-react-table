---
"@monabbir/shadcn-react-table": patch
---

**Changed:** The rows of a table without `enableRowOrdering` or `enableRowDragging` are no longer set up for drag and drop, so large tables show faster and dragging a column no longer renders every row again. Tables in a `DataTableDndProvider` keep their rows as drop targets. When you turn row ordering or dragging on for the first time in a table that is already shown, its rows are mounted again, so state kept inside your own cell components starts over; a row being edited waits until its edit is over. The focus stays on the same cell or control of its row, and a table that becomes a table of editors (`editDisplayMode: "table"`) keeps what is typed when dragging is turned on later.
