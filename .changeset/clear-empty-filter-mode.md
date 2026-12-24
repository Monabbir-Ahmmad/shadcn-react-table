---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Clearing a column filter in the Empty or Not empty mode (from the column menu, a reset button or `resetColumnFilters()`) brings the filter field back. It kept saying "Empty" while nothing was filtered.
