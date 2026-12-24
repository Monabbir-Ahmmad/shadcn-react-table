---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** With controlled `pagination`, a filter or search that leaves fewer pages than the current one now goes back to the first page. It landed on the last page, and `onPaginationChange` was called twice. Changing the mode of the global search during a search goes back to the first page too, and a `bigint` filter value no longer makes every later state change throw.
