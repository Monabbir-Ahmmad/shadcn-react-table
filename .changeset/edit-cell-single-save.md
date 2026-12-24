---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** With `editDisplayMode: "table"`, leaving a field no longer saves again what Enter has just saved while the data has not changed yet. Pressing Enter again still repeats the save, for one that failed.
