---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The docs of two options said something else than the table does. Auto-sizing a column measures the rows of the current page, not every page; without pagination it measures all rows. `renderRowActions` adds to the row-actions column, next to the built-in edit button and menu; it does not replace them.
