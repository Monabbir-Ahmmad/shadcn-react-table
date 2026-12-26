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

/** What going through the selection once finds, and what it was found with.
 *  It holds for as long as those stay the same objects, as they do until the
 *  selection, the data, the filters or the columns change. */
interface SelectionWalk {
  rowSelection: object
  filtered: object
  manualPagination: boolean
  groupColumns: object | null
  /** The keys that are selected, whether they are rows of the table or not. */
  keys: number
  selected: number
  pastFilters: boolean
}

// The banner asks on every render of the parts around the body, which is each
// pointer move while a column is resized, so the walk is kept. Not with the
// selection, which an app may hold for longer than the table and its rows.
const selectionWalks = new WeakMap<object, SelectionWalk>()

/**
 * The "n of total rows selected" counts. Both are data rows, never group
 * headings, which have their own checkbox and their own key in the selection.
 *
 * - `selected`: every row that `rowSelection` holds, also on another page, in
 *   a closed tree row or hidden by a filter. Not a tree row that only shows as
 *   checked because its children are: an action on the selection leaves it
 *   out. Under manual pagination the selected rows of the pages that are not
 *   loaded count by their key.
 * - `total`: the rows there are to select from: `rowCount` when it is given,
 *   otherwise the rows that pass the filters, or all rows when the selection
 *   reaches past the filters.
 */
export function selectionCounts<TData extends RowData>(
  table: DataTableInstance<TData>
): { selected: number; total: number } {
  const { rowSelection } = table.getState()
  const all = table.getCoreRowModel()
  // Kept with the rows, so that it is gone with them.
  let walk = selectionWalks.get(all)
  if (walk?.rowSelection !== rowSelection) walk = undefined
  // Nothing is selected, which the selection alone tells: the usual case, and
  // no row is looked at for it.
  if (walk?.keys === 0) return { selected: 0, total: 0 }

  const { rowCount } = table.options
  const manualPagination = !!table.options.manualPagination
  const { enableGrouping, enablePagination } = dt(table)
  const filtered = table.getFilteredRowModel()
  // Whose group headings a key may be, where keys of rows that are not loaded
  // count too.
  const groupColumns =
    manualPagination && enableGrouping ? table.getAllLeafColumns() : null

  if (
    !walk ||
    walk.filtered !== filtered ||
    walk.manualPagination !== manualPagination ||
    walk.groupColumns !== groupColumns
  ) {
    // TanStack keys a group heading by its column and value ("city:Paris").
    const groupPrefixes = groupColumns?.map((column) => `${column.id}:`) ?? []
    let keys = 0
    let selected = 0
    let pastFilters = false
    // By the keys of the selection, not by the rows: one selected row in a
    // long table is one look-up.
    for (const id of Object.keys(rowSelection)) {
      if (!rowSelection[id]) continue
      keys += 1
      if (all.rowsById[id]) {
        selected += 1
        if (!filtered.rowsById[id]) pastFilters = true
      } else if (
        manualPagination &&
        !groupPrefixes.some((prefix) => id.startsWith(prefix))
      ) {
        selected += 1
      }
    }
    walk = {
      rowSelection,
      filtered,
      manualPagination,
      groupColumns,
      keys,
      selected,
      pastFilters,
    }
    selectionWalks.set(all, walk)
  }
  const { keys, selected, pastFilters } = walk
  if (keys === 0) return { selected: 0, total: 0 }

  let total = (pastFilters ? all : filtered).flatRows.length
  if (rowCount != null) total = rowCount
  else if (manualPagination && enablePagination) {
    total = pageRange(table).totalRows
  }
  // The server's total can be smaller: it follows the server's filters, and it
  // may not count the children of tree rows.
  return { selected, total: Math.max(total, selected) }
}
