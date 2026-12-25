---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** `enableFilters` can be turned back on. After it went from `false` to `true` or to `undefined`, or was left out, as when it follows a condition such as `rows.length > 0`, column filters and the search no longer filtered the rows until the table was mounted again. A `manualFiltering` of your own is kept.
