---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Rows follow a changed answer of an `enableRowSelection` or `enableEditing` function, and cells that read `table.options.meta` follow a changed value in it. They kept the old checkbox, Edit button, editor or text until something else redrew the row. What redraws every row is a changed value in `meta`, or a changed item in an array or plain object directly inside it; deeper values, dates and class instances count as changed when they are new objects. An inline `meta` with the same values redraws nothing, and neither does a new function in it: cells that call `table.options.meta` functions from their event handlers always get the newest one. If a cell calls such a function while it draws, put the value its result depends on in `meta` too.
