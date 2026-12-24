---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The global search marks its matches only in the columns it searches. Columns with `enableGlobalFilter: false`, or that `getColumnCanGlobalFilter` leaves out, were marked too, as if they were the reason a row was found.
