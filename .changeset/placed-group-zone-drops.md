---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** A `DataTableDropToGroupZone` that you place in your own layout takes a dragged column: next to `<DataTable />`, inside a `DataTableDndProvider`, in `renderTopToolbar`, or in the custom actions of a top toolbar. It is highlighted while a column is over it, and a drop groups by that column. The pointer has to be on the zone. With the keyboard, the up and down arrow keys move a column to a zone above or below the headers, and the left and right arrow keys only move it along the headers. Before, it showed "Drag a column here to group by it" but never took the drop, and with the built-in zone also shown, a column held over yours highlighted the built-in one. The `<DataTable />` of the same table has to be on the page: it makes your zone a drop target. A zone hidden with `display: none` takes no drop, and neither does one outside a table that is in full screen.
