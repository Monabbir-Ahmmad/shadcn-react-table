---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Two guides said something else than the table does. The composition guide's list of parts said that `DataTableColumnFilter` takes `column` (it takes `header`), called `DataTableDensityToggle` a menu (it is a button that goes to the next density) and `DataTableViewOptions` a menu that reorders columns (it shows and hides them), and left out `DataTableFacetFilter` and `DataTableResetFilters`. It also did not say that with `positionPagination: "top"` or `"both"` the table draws its own pagination above itself, also with its toolbars off, so a `DataTablePagination` that you place shows twice: set `positionPagination: "none"`. The pagination guide said that the exported `DataTablePagination` can be placed anywhere with `paginationDisplayMode: "custom"`; it draws nothing in that mode. To place it yourself, keep `"default"` or `"pages"` and set `positionPagination: "none"`.
