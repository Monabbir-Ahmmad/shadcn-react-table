---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Rows follow a changed answer of an `enableRowSelection` or `enableEditing` function, and cells that read `table.options.meta` follow a changed value in it. They kept the old checkbox, Edit button, editor or text until something else redrew the row. An inline `meta` object with the same values redraws nothing; keep functions in it stable (`useCallback`), as a new function redraws every row.
