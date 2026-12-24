---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** With server pagination and an unknown number of pages (`pageCount: -1`), "Go to last page" is disabled (it went to the first page) and `paginationDisplayMode: "pages"` lists the pages reached so far. Without a `rowCount`, the page range no longer reads "11–10 of 10".
