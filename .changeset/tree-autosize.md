---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Auto-sizing the first column of a tree counts the indentation of each row, so deep names are no longer cut. The 400px cap applies to each name before its indentation, so a deep row with a short name no longer widens a column held back by a long name.
