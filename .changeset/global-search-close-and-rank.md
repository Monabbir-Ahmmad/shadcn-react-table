---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The search box stays closed when `setShowGlobalFilter(false)` closes it while it holds a typed search, and when its button closes it while the search is stored late (a router, async state). It opened again by itself. With `enableGlobalFilterRankedResults`, a row is ranked by its best matching column; it was ranked by the first column that matched at all, so an exact match further right came after weaker ones.
