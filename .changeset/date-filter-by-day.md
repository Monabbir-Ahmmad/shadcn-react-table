---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The `equals` and `notEquals` modes of the `date` and `date-range` filters compare whole days, as documented. `equals`, the default of a date column, only matched cells that were a `Date` at exactly midnight.
