---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Two guides said something else than the table does. The composition guide's list of parts said that `DataTableColumnFilter` takes `column` (it takes `header`), called `DataTableDensityToggle` a menu (it is a button that goes to the next density), `DataTableViewOptions` a menu that reorders columns (it shows and hides them) and a `DataTableDropToGroupZone` that you place a drop zone (a column can be dropped only on the zone that `<DataTable />` draws), and left out `DataTableFacetFilter` and `DataTableResetFilters`. The pagination guide said that the exported `DataTablePagination` can be placed anywhere with `paginationDisplayMode: "custom"`; it draws nothing in that mode. To place it yourself, keep `"default"` or `"pages"` and set `positionPagination: "none"`.
