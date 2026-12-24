---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** `table.autoSizeAllColumns()` no longer blocks the page for seconds in long tables with spanned cells (`spanColumns`). It now sets all the widths in one step, so `onColumnSizingChange` is called once instead of once per column. Fitting a column no longer adds the room for the header's buttons to the width of its values, so a column that is wider than its header fits its text, also when it is drawn in capitals or with wide letter spacing. A footer wider than the values (a total) is fitted too. Columns with their own `cell` keep that room.
