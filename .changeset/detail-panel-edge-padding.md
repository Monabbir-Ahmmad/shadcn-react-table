---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** A detail panel no longer gets the table's edge padding on both sides of its cell, on top of its own. Its cell is marked `data-slot="data-table-detail-cell"`, and a padding class passed through `slotProps.detailPanel` now applies.
