---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** `table.autoSizeAllColumns()` no longer blocks the page for seconds in long tables with spanned cells (`spanColumns`). It now sets all the widths in one step, so `onColumnSizingChange` is called once instead of once per column. The widths are the same.
