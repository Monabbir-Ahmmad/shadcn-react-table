---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** `defaultColumn` now counts where it was ignored: its `meta.filterMode` and `meta.filterVariant` decide how a column filters (the filter menu already showed them), its `cell` is kept while a search is highlighted, and its `minSize` is the smallest width of every column with no `minSize` of its own.
