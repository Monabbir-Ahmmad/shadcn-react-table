---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** A column with a nested key (`accessorKey: "address.zip"`), or one with an `accessorFn` named by its header, now uses its `meta.filterVariant` and `meta.filterMode` and keeps its custom cell while a search is highlighted.
