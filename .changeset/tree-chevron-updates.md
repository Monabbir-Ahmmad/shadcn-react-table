---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Rows show or hide their chevron when `getRowCanExpand` changes its answer, instead of keeping the one they had. Only the rows whose answer changes draw again, so an inline `getRowCanExpand` is fine.
