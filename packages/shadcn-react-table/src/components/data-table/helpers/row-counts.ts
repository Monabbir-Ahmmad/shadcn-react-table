import type { RowData } from "@tanstack/react-table"

import { dt } from "../core/internal"
import type { DataTableInstance } from "../core/types"

/**
 * The page range under manual pagination without a `rowCount`: the table holds
 * one page and nobody said how many rows there are. The range is what the page
 * shows, and the total is as much as is known: exact on the last of
 * `pageCount` pages, a full last page before that, and the rows reached so far
 * when the number of pages is unknown (`pageCount: -1`).
 */
function pageRangeOfUnknownTotal<TData extends RowData>(
  table: DataTableInstance<TData>,
  first: number
) {
  const { pageIndex, pageSize } = table.getState().pagination
  // The top-level data rows: neither open tree rows nor group headings.
  const onPage = table.getPreGroupedRowModel().rows.length
  const end = first + onPage
  const pageCount = table.options.pageCount ?? -1
  const hasPagesLeft = Number.isFinite(pageCount) && pageIndex < pageCount - 1
  return {
    start: onPage === 0 ? 0 : first + 1,
    end: onPage === 0 ? 0 : end,
    totalRows: hasPagesLeft ? Math.max(end, pageCount * pageSize) : end,
  }
}

/**
 * The "start–end of total" range. With rows grouped and the groups' rows
 * paginated with them, it counts data rows only: a group's heading row is not
 * a record, so "of n" is the number of records.
 */
export function pageRange<TData extends RowData>(
  table: DataTableInstance<TData>
): { start: number; end: number; totalRows: number } {
  const { pageIndex, pageSize } = table.getState().pagination
  // An infinite page size has one page: 0 × Infinity is not a number.
  const first = pageIndex * pageSize || 0
  const { manualPagination, rowCount } = table.options
  if (manualPagination && rowCount == null) {
    return pageRangeOfUnknownTotal(table, first)
  }
  const grouped =
    table.getState().grouping.length > 0 &&
    table.options.paginateExpandedRows !== false &&
    !manualPagination
  if (!grouped) {
    const totalRows = table.getRowCount()
    // No row on this page: the table is empty, or the page is past the end.
    if (first >= totalRows) return { start: 0, end: 0, totalRows }
    return {
      start: first + 1,
      end: Math.min(first + pageSize, totalRows),
      totalRows,
    }
  }
  let before = 0
  let onPage = 0
  let totalRows = 0
  table.getPrePaginatedRowModel().rows.forEach((row, index) => {
    if (row.getIsGrouped()) return
    totalRows += 1
    if (index < first) before += 1
    else if (index < first + pageSize) onPage += 1
  })
  return {
    start: onPage === 0 ? 0 : before + 1,
    end: onPage === 0 ? 0 : before + onPage,
    totalRows,
  }
}

/**
 * The "n of total rows selected" counts. Both are data rows, never group
 * headings, which have their own checkbox and their own key in the selection.
 *
 * - `selected`: every selected row, also on another page, in a closed tree row
 *   or hidden by a filter. A tree row whose children are all selected shows as
 *   checked, so it counts too. Under manual pagination the selected rows of the
 *   pages that are not loaded count by their key.
 * - `total`: the rows there are to select from: `rowCount` when it is given,
 *   otherwise the rows that pass the filters, or all rows when the selection
 *   reaches past the filters.
 */
export function selectionCounts<TData extends RowData>(
  table: DataTableInstance<TData>
): { selected: number; total: number } {
  const { rowSelection } = table.getState()
  const selectedIds = Object.keys(rowSelection).filter((id) => rowSelection[id])
  if (selectedIds.length === 0) return { selected: 0, total: 0 }

  const { manualPagination, rowCount } = table.options
  const { enableGrouping, enablePagination } = dt(table)
  const all = table.getCoreRowModel()
  const filtered = table.getFilteredRowModel()

  let selected = 0
  let pastFilters = false
  for (const row of all.flatRows) {
    // A filter can leave a tree row fewer children to be checked by.
    const shown = filtered.rowsById[row.id]
    const { subRows } = shown ?? row
    const isChecked =
      rowSelection[row.id] ||
      (subRows.length > 0 &&
        row.getCanSelect() &&
        row.getCanMultiSelect() &&
        (shown ?? row).getIsAllSubRowsSelected())
    if (!isChecked) continue
    selected += 1
    if (!shown) pastFilters = true
  }

  if (manualPagination) {
    // TanStack keys a group heading by its column and value ("city:Paris").
    const groupPrefixes = enableGrouping
      ? table.getAllLeafColumns().map((column) => `${column.id}:`)
      : []
    selected += selectedIds.filter(
      (id) =>
        !all.rowsById[id] &&
        !groupPrefixes.some((prefix) => id.startsWith(prefix))
    ).length
  }

  let total = (pastFilters ? all : filtered).flatRows.length
  if (rowCount != null) total = rowCount
  else if (manualPagination && enablePagination) {
    total = pageRange(table).totalRows
  }
  // The server's total can be smaller: it follows the server's filters, and it
  // may not count the children of tree rows.
  return { selected, total: Math.max(total, selected) }
}
