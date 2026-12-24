---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** With `enableGrouping` off, a table that still has a `grouping` state (switched off while grouped, or restored from saved state) shows the values of the grouped column, in the column's own place. Its cells were empty and it stayed at the front.
