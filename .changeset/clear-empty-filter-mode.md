---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Clearing a column filter in the Empty or Not empty mode (from the column menu, a reset button or `resetColumnFilters()`) brings the filter field back. It kept saying "Empty" while nothing was filtered. A value that something else sets for the column (a toolbar filter, `setColumnFilters`, a saved view) ends the Empty mode too, instead of listing the blank rows.
