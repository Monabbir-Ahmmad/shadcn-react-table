---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Filtering and searching tables with many rows is faster. The filter mode was looked up again for every row and every searched column, which took longer than the filtering itself.
