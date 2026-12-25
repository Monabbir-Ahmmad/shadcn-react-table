---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** `DataTableBottomToolbar` can be placed next to `<DataTable />`. `enableBottomToolbar: false` turned off the one that you placed as well as the table's own, so the page showed two bottom toolbars or none. The option now only says whether `<DataTable />` draws its own: set it to `false` and place yours. Your toolbar still follows `positionPagination` and `enablePagination` (no pagination in it with `"top"`, `"none"` or `enablePagination: false`), and draws nothing when it has neither pagination nor `renderBottomToolbarCustomActions` to show. A toolbar replaced with `renderBottomToolbar` is still drawn by `<DataTable />` whatever `enableBottomToolbar` says.
