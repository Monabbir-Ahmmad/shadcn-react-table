---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The footer shows when a visible column or column group has one. A `footer` on a column group alone was never shown, and hiding the only column with a footer left an empty row.
