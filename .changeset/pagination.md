---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Pagination:

- With controlled `pagination`, a filter that leaves fewer pages goes to the first page, and calls `onPaginationChange` once.
- With an unknown number of pages (`pageCount: -1`), "Go to last page" is disabled, and the page range no longer reads "11–10 of 10".
- The rows-per-page menu lists a page size that is not in `pageSizeOptions`.
