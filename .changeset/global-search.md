---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Global search:

- The search box stays closed when it is closed while it holds a search.
- The fuzzy search no longer finds blank cells for "null" or "undefined".
- Matches are marked only in the columns that are searched, and a mark no longer makes its value wider.
- `enableGlobalFilterRankedResults` ranks a row by its best matching column.
- A search set from outside while the box is closed no longer logs a React error.
